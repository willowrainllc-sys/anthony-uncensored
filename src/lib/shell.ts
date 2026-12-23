import "server-only";
import { spawn } from "node:child_process";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Stateless PowerShell execution for serverless hosts (Vercel).
 *
 * Why not a resident PTY: on Vercel every request can land on a different
 * instance, so an in-memory session/polling design loses the process, its
 * output buffer and its line state between requests (the live symptom was
 * a banner, repeated "p" characters, no prompt and no echo).
 *
 * Instead each submitted line runs in a real, fresh PowerShell Core
 * process (`pwsh -Command`) on the server. The terminal frontend echoes
 * locally and renders the prompt itself, so typing never depends on a
 * server round-trip. Session state that users expect to persist — the
 * current directory and small files in the workspace — travels in a
 * signed, httpOnly cookie: files are materialised into a per-request
 * temp workspace before the command runs and captured back afterwards.
 * That makes `Set-Content a.txt hi` followed by `Get-Content a.txt`
 * work even when the two requests hit different instances.
 */

const PWSH_CANDIDATES = [
  process.env.PWSH_PATH?.trim(),
  "/usr/bin/pwsh",
  "/usr/local/bin/pwsh",
  "/tmp/pwsh/pwsh",
].filter(Boolean) as string[];
const PWSH_RUNTIME = "/tmp/pwsh/pwsh";
const COMMAND_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 200_000;
const MAX_STATE_FILES = 24;
const MAX_STATE_BYTES = 2_600; // keep the signed cookie well under 4 KB
export const SHELL_STATE_COOKIE = "au-shell-state";

let pwshPromise: Promise<string> | null = null;

/**
 * Minimal streaming tar.gz extractor. Serverless images (Vercel) have no
 * /bin/tar, which is why the previous download-and-extract path always
 * failed live with `spawn /bin/tar ENOENT`.
 */
async function extractTarGz(body: ReadableStream<Uint8Array>, dest: string) {
  const gunzip = zlib.createGunzip();
  Readable.fromWeb(body as never).pipe(gunzip);
  let buffer = Buffer.alloc(0);
  let fileRemaining = 0;
  let filePad = 0;
  let fileStream: fs.WriteStream | null = null;
  const skipLocales = /^(cs|de|es|fr|it|ja|ko|pl|pt-BR|ru|tr|zh-Hans|zh-Hant)\//;
  const closeFile = async () => {
    if (fileStream) {
      const stream = fileStream;
      fileStream = null;
      await new Promise<void>((resolve) => stream.end(() => resolve()));
    }
  };
  for await (const chunk of gunzip) {
    buffer = Buffer.concat([buffer, chunk as Buffer]);
    for (;;) {
      if (fileRemaining > 0 || filePad > 0) {
        if (buffer.length === 0) break;
        if (fileRemaining > 0) {
          const take = Math.min(fileRemaining, buffer.length);
          if (fileStream) fileStream.write(buffer.subarray(0, take));
          buffer = buffer.subarray(take);
          fileRemaining -= take;
          if (fileRemaining === 0) await closeFile();
        } else {
          const take = Math.min(filePad, buffer.length);
          buffer = buffer.subarray(take);
          filePad -= take;
        }
        continue;
      }
      if (buffer.length < 512) break;
      const header = buffer.subarray(0, 512);
      buffer = buffer.subarray(512);
      const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
      if (!name) continue; // end-of-archive zero block
      const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
      const fullName = prefix ? `${prefix}/${name}` : name;
      const size = parseInt(header.subarray(124, 136).toString("utf8").trim() || "0", 8) || 0;
      const mode = parseInt(header.subarray(100, 108).toString("utf8").trim() || "644", 8) || 0o644;
      const type = String.fromCharCode(header[156] || 48);
      fileRemaining = size;
      filePad = (512 - (size % 512)) % 512;
      const rel = safeRel(fullName.replace(/\/$/, ""));
      if (!rel || skipLocales.test(fullName)) {
        fileStream = null; // discard this entry's bytes
      } else if (type === "5") {
        fs.mkdirSync(path.join(dest, rel), { recursive: true });
        fileStream = null;
      } else if (type === "0" || type === "\0") {
        const outPath = path.join(dest, rel);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fileStream = fs.createWriteStream(outPath, { mode });
      } else {
        fileStream = null; // links etc.: not present in the pwsh tarball
      }
      if (fileRemaining === 0 && fileStream) await closeFile();
    }
  }
  await closeFile();
}

/** Real PowerShell Core: installed pwsh, else official release cached in /tmp. */
export function ensurePwsh(): Promise<string> {
  for (const candidate of PWSH_CANDIDATES) {
    if (fs.existsSync(candidate)) return Promise.resolve(candidate);
  }
  if (!pwshPromise) {
    pwshPromise = (async () => {
      const version = process.env.PWSH_VERSION?.trim() || "7.4.6";
      const url = `https://github.com/PowerShell/PowerShell/releases/download/v${version}/powershell-${version}-linux-x64.tar.gz`;
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok || !res.body) throw new Error(`PowerShell download failed (${res.status}).`);
      const tmpDir = `/tmp/pwsh-dl-${crypto.randomBytes(6).toString("hex")}`;
      fs.mkdirSync(tmpDir, { recursive: true });
      await extractTarGz(res.body, tmpDir);
      fs.chmodSync(`${tmpDir}/pwsh`, 0o755);
      try {
        fs.renameSync(tmpDir, "/tmp/pwsh");
        return PWSH_RUNTIME;
      } catch {
        // Another request won the race, or /tmp/pwsh exists partially.
        if (fs.existsSync(PWSH_RUNTIME)) return PWSH_RUNTIME;
        return `${tmpDir}/pwsh`;
      }
    })().catch((e) => {
      pwshPromise = null;
      throw e;
    });
  }
  return pwshPromise;
}

export function shellCapability() {
  return "pwsh" as const;
}

export interface ShellResult {
  command: string;
  output: string;
  cwd: string;
  exitCode: number;
  truncated: boolean;
  durationMs: number;
}

export interface ShellState {
  cwd: string; // relative to workspace root, "" = root
  files: Record<string, string>; // relative path -> base64 content
}

function sign(payload: string) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim() || "dev-only";
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

function ownerHash(userId: string) {
  return crypto.createHash("sha256").update(userId).digest("hex").slice(0, 16);
}

function safeRel(p: string): string | null {
  const norm = path.posix.normalize(p.replace(/\\/g, "/")).replace(/^\.\//, "");
  if (!norm || norm === "." || norm.startsWith("../") || norm === ".." || path.posix.isAbsolute(norm)) return null;
  if (norm.split("/").some((seg) => seg === ".." || seg === "")) return null;
  return norm;
}

export function readShellState(cookieHeader: string | null, userId: string): ShellState {
  const empty: ShellState = { cwd: "", files: {} };
  const match = (cookieHeader ?? "").match(new RegExp(`(?:^|;\\s*)${SHELL_STATE_COOKIE}=([^;]+)`));
  if (!match) return empty;
  try {
    const [payloadB, sig] = decodeURIComponent(match[1]).split(".");
    const payload = Buffer.from(payloadB, "base64url").toString("utf8");
    if (sig !== sign(payload)) return empty;
    const data = JSON.parse(payload) as { o: string; cwd?: string; files?: Record<string, string> };
    if (data.o !== ownerHash(userId)) return empty;
    const files: Record<string, string> = {};
    for (const [name, content] of Object.entries(data.files ?? {}).slice(0, MAX_STATE_FILES)) {
      const rel = safeRel(name);
      if (rel && typeof content === "string") files[rel] = content;
    }
    return { cwd: data.cwd ? (safeRel(data.cwd) ?? "") : "", files };
  } catch {
    return empty;
  }
}

export function shellStateCookieValue(state: ShellState, userId: string) {
  const payload = JSON.stringify({ o: ownerHash(userId), cwd: state.cwd, files: state.files });
  const value = `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
  return `${SHELL_STATE_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}

export function clearShellStateCookieValue() {
  return `${SHELL_STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function displayCwd(state: ShellState) {
  return state.cwd ? `~/${state.cwd}` : "~";
}

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\x1b[()][AB012]/g;
const MARKER = "__AU_STATE__";

function captureFiles(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  let total = 0;
  const walk = (dir: string, rel: string) => {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (Object.keys(files).length >= MAX_STATE_FILES) return;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      const childPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(childPath, childRel);
      else if (entry.isFile()) {
        try {
          const buf = fs.readFileSync(childPath);
          const encoded = buf.toString("base64");
          if (total + encoded.length > MAX_STATE_BYTES) continue;
          total += encoded.length;
          files[childRel] = encoded;
        } catch { /* unreadable file: skip */ }
      }
    }
  };
  walk(root, "");
  return files;
}

/**
 * Run one command line in real PowerShell Core and return its output plus
 * the updated persistent state (cwd + small workspace files).
 */
export async function runShellCommand(
  userId: string,
  command: string,
  state: ShellState,
): Promise<{ result: ShellResult; state: ShellState }> {
  const pwsh = await ensurePwsh();
  const startedAt = Date.now();
  const root = `/tmp/uncensored-shell/${ownerHash(userId)}-${crypto.randomBytes(6).toString("hex")}`;
  fs.mkdirSync(root, { recursive: true });
  for (const [name, content] of Object.entries(state.files)) {
    const dest = path.join(root, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(content, "base64"));
  }
  const startCwd = state.cwd ? path.join(root, state.cwd) : root;
  fs.mkdirSync(startCwd, { recursive: true });

  // Wrapper: run the user's line, then emit a machine-readable marker with
  // the final location so cwd changes (Set-Location / cd) persist.
  const script = [
    `$ErrorActionPreference = 'Continue'`,
    `Set-Location -LiteralPath ${JSON.stringify(startCwd)}`,
    `try {`,
    command,
    `} catch { Write-Host ($_ | Out-String) }`,
    `$__auCode = if ($null -ne $LASTEXITCODE) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }`,
    `Write-Host "${MARKER}:$($__auCode):$($PWD.Path)"`,
  ].join("\n");
  const encoded = Buffer.from(script, "utf16le").toString("base64");

  const { stdout, stderr, code } = await new Promise<{
    stdout: string; stderr: string; code: number;
  }>((resolve, reject) => {
    const child = spawn(
      /*turbopackIgnore: true*/ pwsh,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", encoded],
      {
        cwd: startCwd,
        env: {
          NODE_ENV: process.env.NODE_ENV ?? "production",
          PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
          HOME: root,
          TERM: "dumb",
          NO_COLOR: "1",
          PSStyle: "PlainText",
          POWERSHELL_TELEMETRY_OPTOUT: "1",
          POWERSHELL_UPDATECHECK: "Off",
          DOTNET_CLI_TELEMETRY_OPTOUT: "1",
          DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1",
        },
      },
    );
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Command timed out after ${COMMAND_TIMEOUT_MS / 1000}s.`));
    }, COMMAND_TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
      if (out.length > MAX_OUTPUT_BYTES * 2) out = out.slice(-MAX_OUTPUT_BYTES);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString("utf8");
      if (err.length > MAX_OUTPUT_BYTES * 2) err = err.slice(-MAX_OUTPUT_BYTES);
    });
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({ stdout: out, stderr: err, code: exitCode ?? 0 });
    });
  }).finally(() => {
    // State is captured below before cleanup; keep root until then.
  });

  let exitCode = code;
  let cwdRel = state.cwd;
  let output = stdout;
  const markerMatch = output.match(new RegExp(`${MARKER}:(\\d+):([^\\r\\n]*)\\s*$`));
  if (markerMatch) {
    exitCode = Number(markerMatch[1]) || 0;
    const finalPath = markerMatch[2].trim();
    const rel = path.relative(root, finalPath);
    cwdRel = rel && !rel.startsWith("..") ? (safeRel(rel) ?? "") : "";
    output = output.slice(0, markerMatch.index);
  }
  if (stderr.trim()) output = output ? `${output.replace(/\s+$/, "")}\n${stderr}` : stderr;
  output = output.replace(ANSI, "").replace(/\r\n/g, "\n").replace(/\r/g, "").replace(/\s+$/, "");

  const nextState: ShellState = { cwd: cwdRel, files: captureFiles(root) };
  fs.rmSync(root, { recursive: true, force: true });

  let truncated = false;
  if (Buffer.byteLength(output, "utf8") > MAX_OUTPUT_BYTES) {
    output = `…output truncated to the last ${Math.round(MAX_OUTPUT_BYTES / 1000)} KB…\n${output.slice(-MAX_OUTPUT_BYTES)}`;
    truncated = true;
  }

  return {
    result: {
      command,
      output,
      cwd: displayCwd(nextState),
      exitCode,
      truncated,
      durationMs: Date.now() - startedAt,
    },
    state: nextState,
  };
}

export function shellStatus(userId: string, state?: ShellState) {
  return {
    installed: true,
    backend: shellCapability(),
    mode: "stateless" as const,
    running: true,
    busy: false,
    workdir: "~",
    cwd: state ? displayCwd(state) : "~",
    user: ownerHash(userId),
  };
}

// Back-compat shims for older callers: no resident session exists anymore.
export function getShell(userId: string) {
  return {
    async run(command: string): Promise<ShellResult> {
      const { result } = await runShellCommand(userId, command, { cwd: "", files: {} });
      return result;
    },
  };
}
export function resetShell(_userId: string) {
  return true;
}
