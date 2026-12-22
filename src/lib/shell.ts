import "server-only";
import { spawn, execFile, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";

const PWSH_PATH =
  process.env.PWSH_PATH?.trim() || ["/usr/bin/pwsh","/usr/local/bin/pwsh","/home/user/.local/pwsh/pwsh","/tmp/pwsh/pwsh"].find(p=>fs.existsSync(p)) || "/usr/bin/pwsh";
const WORKDIR_BASE = process.env.SHELL_WORKDIR?.trim() || "/tmp/uncensored-shell";
function userWorkdir(userId="anon"){const safe=userId.replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,64);const dir=`${WORKDIR_BASE}/${safe}`;fs.mkdirSync(dir,{recursive:true});return dir;}
const WORKDIR = userWorkdir();
const IDLE_MS = 15 * 60 * 1000;
const COMMAND_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 200_000;
const SENTINEL = "__AU_DONE__";
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\x1b[()][AB012]/g;

const HAS_PWSH = fs.existsSync(/*turbopackIgnore: true*/ PWSH_PATH);
const PWSH_RUNTIME = "/tmp/pwsh/pwsh";
let pwshPromise: Promise<string> | null = null;
/** Real PowerShell Core: use installed pwsh, else download official release to /tmp (cached per instance). */
export function ensurePwsh(): Promise<string> {
  if (fs.existsSync(PWSH_PATH)) return Promise.resolve(PWSH_PATH);
  if (fs.existsSync(PWSH_RUNTIME)) return Promise.resolve(PWSH_RUNTIME);
  if (!pwshPromise) {
    pwshPromise = (async () => {
      const version = process.env.PWSH_VERSION?.trim() || "7.4.6";
      const url = `https://github.com/PowerShell/PowerShell/releases/download/v${version}/powershell-${version}-linux-x64.tar.gz`;
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`PowerShell download failed (${res.status}).`);
      fs.mkdirSync("/tmp/pwsh", { recursive: true });
      const tarPath = "/tmp/pwsh.tar.gz";
      fs.writeFileSync(tarPath, Buffer.from(await res.arrayBuffer()));
      await new Promise<void>((resolve, reject) =>
        execFile("/bin/tar", ["-xzf", tarPath, "-C", "/tmp/pwsh"], (e) => (e ? reject(e) : resolve())),
      );
      fs.chmodSync(PWSH_RUNTIME, 0o755);
      return PWSH_RUNTIME;
    })().catch((e) => { pwshPromise = null; throw e; });
  }
  return pwshPromise;
}

/** Which backend the terminal will use on this host. */
export function shellCapability() {
  return "pwsh" as const; // installed or downloaded on first use
}

function cleanOutput(raw: string) {
  const text = raw.replace(ANSI, "").replace(/\r\n/g, "\n").replace(/\r/g, "");
  return text.replace(/^\s*\n/, "").trimEnd();
}

/**
 * One-shot real PowerShell Core execution.
 */
async function runOneShot(command: string): Promise<ShellResult> {
  const pwsh = await ensurePwsh();
  const startedAt = Date.now();
  const child = spawn(/*turbopackIgnore: true*/ pwsh, ["-NoLogo","-NoProfile","-NonInteractive","-Command",command], { cwd: WORKDIR, env: { PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin", HOME: WORKDIR, NO_COLOR: "1", TERM: "dumb" } });

  return new Promise<ShellResult>((resolve, reject) => {
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(
        new Error(`Command timed out after ${COMMAND_TIMEOUT_MS / 1000}s.`),
      );
    }, COMMAND_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
      if (out.length > MAX_OUTPUT_BYTES * 2) out = out.slice(-MAX_OUTPUT_BYTES);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString("utf8");
      if (err.length > MAX_OUTPUT_BYTES * 2) err = err.slice(-MAX_OUTPUT_BYTES);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      let text = cleanOutput(`${out}${err}`);
      const bytes = Buffer.byteLength(text, "utf8");
      let truncated = false;
      if (bytes > MAX_OUTPUT_BYTES) {
        text = `…output truncated to the last ${Math.round(MAX_OUTPUT_BYTES / 1000)} KB…\n${text.slice(-MAX_OUTPUT_BYTES)}`;
        truncated = true;
      }
      resolve({
        command,
        output: text,
        cwd: WORKDIR,
        exitCode: code ?? 0,
        truncated,
        durationMs: Date.now() - startedAt,
      });
    });
  });
}

export interface ShellResult {
  command: string;
  output: string;
  cwd: string;
  exitCode: number;
  truncated: boolean;
  durationMs: number;
}

interface Job {
  id: number;
  command: string;
  resolve: (result: ShellResult) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
  startedAt: number;
}

class ShellSession {
  readonly userId: string;
  readonly startedAt = Date.now();
  lastUsed = Date.now();

  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = "";
  private job: Job | null = null;
  private seq = 0;
  private exited = false;

  constructor(userId: string) {
    this.userId = userId;
  }

  private async ensure(): Promise<ChildProcessWithoutNullStreams> {
    if (this.child && !this.exited) return this.child;
    const pwsh = await ensurePwsh();
    const child = spawn(
      /*turbopackIgnore: true*/ pwsh,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", "-"],
      {
        cwd: WORKDIR,
        env: {
          PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
          HOME: WORKDIR,
          TERM: "dumb",
          NO_COLOR: "1",
          PSStyle: "PlainText",
        },
      },
    );
    child.stdout.on("data", (chunk: Buffer) => this.onData(chunk));
    child.stderr.on("data", (chunk: Buffer) => this.onData(chunk));
    child.on("exit", () => {
      this.exited = true;
      this.rejectJob(new Error("The PowerShell session ended."));
    });
    child.on("error", (error) => {
      this.exited = true;
      this.rejectJob(new Error(error.message));
    });
    this.child = child;
    return child;
  }

  private rejectJob(error: Error) {
    if (!this.job) return;
    clearTimeout(this.job.timer);
    this.job.reject(error);
    this.job = null;
  }

  private onData(chunk: Buffer) {
    this.buffer += chunk.toString("utf8");
    if (this.buffer.length > MAX_OUTPUT_BYTES * 2) {
      this.buffer = this.buffer.slice(-MAX_OUTPUT_BYTES);
    }
    const job = this.job;
    if (!job) return;

    const pattern = new RegExp(`${SENTINEL}:${job.id}:(ok|fail):(.*)`);
    const match = pattern.exec(this.buffer);
    if (!match) return;

    const index = match.index;
    const rawOutput = this.buffer.slice(0, index);
    this.buffer = this.buffer.slice(index + match[0].length);

    clearTimeout(job.timer);
    this.job = null;

    const clean = this.clean(rawOutput);
    job.resolve({
      command: job.command,
      output: clean.text,
      cwd: (match[2] ?? "").trim() || WORKDIR,
      exitCode: match[1] === "ok" ? 0 : 1,
      truncated: clean.truncated,
      durationMs: Date.now() - job.startedAt,
    });
  }

  private clean(raw: string) {
    let text = raw.replace(ANSI, "").replace(/\r\n/g, "\n").replace(/\r/g, "");
    text = text.replace(/^\s*\n/, "");
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes <= MAX_OUTPUT_BYTES) return { text, truncated: false };
    const clipped = text.slice(-MAX_OUTPUT_BYTES);
    return {
      text: `…output truncated to the last ${Math.round(MAX_OUTPUT_BYTES / 1000)} KB…\n${clipped}`,
      truncated: true,
    };
  }

  async run(command: string): Promise<ShellResult> {
    if (this.job) {
      return Promise.reject(
        new Error("A command is still running. Wait for it or stop it first."),
      );
    }
    const child = await this.ensure();
    if (this.exited) {
      return Promise.reject(new Error("The PowerShell session is not running."));
    }

    this.lastUsed = Date.now();
    this.seq += 1;
    const id = this.seq;

    return new Promise<ShellResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.job = null;
        this.restart();
        reject(
          new Error(
            `Command timed out after ${COMMAND_TIMEOUT_MS / 1000}s and the session restarted.`,
          ),
        );
      }, COMMAND_TIMEOUT_MS);

      this.job = {
        id,
        command,
        resolve,
        reject,
        timer,
        startedAt: Date.now(),
      };

      try {
        child.stdin.write(`${command}\n`);
        child.stdin.write(
          `Write-Host "${SENTINEL}:${id}:$(if($?){'ok'}else{'fail'}):$($PWD.Path)"\n`,
        );
      } catch (error) {
        clearTimeout(timer);
        this.job = null;
        reject(new Error((error as Error).message));
      }
    });
  }

  interrupt() {
    if (!this.child || this.exited) return;
    this.restart();
  }

  restart() {
    if (this.job) {
      clearTimeout(this.job.timer);
      this.job.reject(new Error("Session restarted."));
      this.job = null;
    }
    this.buffer = "";
    this.exited = true;
    this.child?.kill("SIGKILL");
    this.child = null;
  }

  isIdle() {
    return !this.job && Date.now() - this.lastUsed > IDLE_MS;
  }

  get busy() {
    return this.job !== null;
  }
}

const globalShells = globalThis as unknown as {
  __auShells?: Map<string, ShellSession>;
};

const shells: Map<string, ShellSession> =
  globalShells.__auShells ?? new Map<string, ShellSession>();
globalShells.__auShells = shells;

function prune() {
  for (const [userId, session] of shells) {
    if (session.isIdle()) {
      session.restart();
      shells.delete(userId);
    }
  }
}

export function getShell(userId: string) {
  prune();
  let session = shells.get(userId);
  if (!session) {
    session = new ShellSession(userId);
    shells.set(userId, session);
  }
  return session;
}

export function resetShell(userId: string) {
  const session = shells.get(userId);
  if (!session) return false;
  session.restart();
  shells.delete(userId);
  return true;
}

export function shellStatus(userId: string) {
  const session = shells.get(userId);
  const capability = shellCapability();
  return {
    installed: capability !== "none",
    backend: capability,
    running: Boolean(session),
    busy: session?.busy ?? false,
    workdir: WORKDIR,
  };
}

/** Raw interactive session for xterm.js: resident pwsh with server-side line
 * discipline (echo, backspace, prompt) since pwsh over pipes has no TTY. */
interface PtySession { child: ChildProcessWithoutNullStreams; buffer: string; seq: number; cols: number; rows: number; line: string; workdir: string; }
const ptySessions = new Map<string, PtySession>();
function ptyPush(s: PtySession, text: string) {
  s.buffer += text; s.seq += text.length;
  if (s.buffer.length > 200000) s.buffer = s.buffer.slice(-200000);
}
export async function ensurePty(userId: string): Promise<PtySession> {
  let s = ptySessions.get(userId);
  if (s && !s.child.killed && s.child.exitCode === null) return s;
  const pwsh = await ensurePwsh();
  const workdir = userWorkdir(userId);
  const child = spawn(/*turbopackIgnore: true*/ pwsh, ["-NoLogo", "-NoProfile", "-NoExit", "-Command", "-"], {
    cwd: workdir,
    env: { PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin", HOME: workdir, TERM: "xterm-256color", NO_COLOR: "1", PSStyle: "PlainText" },
  });
  s = { child, buffer: "", seq: 0, cols: 80, rows: 24, line: "", workdir };
  const sess = s;
  child.stdout.on("data", (c: Buffer) => ptyPush(sess, c.toString("utf8").replace(/\n/g, "\r\n")));
  child.stderr.on("data", (c: Buffer) => ptyPush(sess, c.toString("utf8").replace(/\n/g, "\r\n")));
  child.on("exit", () => { if (ptySessions.get(userId) === sess) ptySessions.delete(userId); });
  ptySessions.set(userId, s);
  ptyPush(s, `PS ${workdir}> `);
  return s;
}
export async function ptyWrite(userId: string, data: string) {
  const s = await ensurePty(userId);
  for (const ch of data) {
    if (ch === "\x03") { s.line = ""; ptyPush(s, "^C\r\n" + `PS ${s.workdir}> `); }
    else if (ch === "\r" || ch === "\n") {
      const cmd = s.line; s.line = ""; ptyPush(s, "\r\n");
      if (cmd.trim()) {
        s.child.stdin.write(cmd + "\n");
        s.child.stdin.write('[Console]::Write("PS $($PWD.Path)> ")\n');
      } else ptyPush(s, `PS ${s.workdir}> `);
    }
    else if (ch === "\x7f" || ch === "\b") {
      if (s.line.length) { s.line = s.line.slice(0, -1); ptyPush(s, "\b \b"); }
    }
    else if (ch >= " ") { s.line += ch; ptyPush(s, ch); }
  }
}
export function ptyRead(userId: string, since: number) {
  const s = ptySessions.get(userId);
  if (!s) return { output: "", seq: 0 };
  const start = Math.max(0, s.buffer.length - (s.seq - since));
  return { output: since === 0 ? s.buffer : s.buffer.slice(start), seq: s.seq };
}
export function ptyResize(userId: string, cols: number, rows: number) {
  const s = ptySessions.get(userId);
  if (s) { s.cols = cols; s.rows = rows; }
  return { cols, rows };
}
