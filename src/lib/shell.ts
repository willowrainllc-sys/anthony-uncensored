import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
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
const HAS_BASH = fs.existsSync(/*turbopackIgnore: true*/ "/bin/bash");

/** Which backend the terminal will use on this host. */
export function shellCapability() {
  if (HAS_PWSH) return "pwsh" as const;
  if (HAS_BASH) return "bash" as const;
  return "none" as const;
}

function cleanOutput(raw: string) {
  const text = raw.replace(ANSI, "").replace(/\r\n/g, "\n").replace(/\r/g, "");
  return text.replace(/^\s*\n/, "").trimEnd();
}

/**
 * Stateless fallback used when PowerShell isn't installed (e.g. serverless).
 * Runs a single command in a fresh shell and returns its output. Bash is used
 * if present because every Linux host has it without an install step.
 */
function runOneShot(command: string): Promise<ShellResult> {
  const capability = shellCapability();
  if (capability === "none") {
    return Promise.reject(
      new Error(
        "This server has no shell available. Install PowerShell (scripts/install-pwsh.sh) or run the app somewhere with bash.",
      ),
    );
  }
  const startedAt = Date.now();
  const child =
    capability === "pwsh"
      ? spawn(
          /*turbopackIgnore: true*/ PWSH_PATH,
          ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command],
          { cwd: WORKDIR, env: { PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin", HOME: WORKDIR, NO_COLOR: "1", TERM: "dumb" } },
        )
      : spawn(/*turbopackIgnore: true*/ "/bin/bash", ["-lc", `Get-Date(){ date; }; Get-ChildItem(){ ls -la "$@"; }; Get-Location(){ pwd; }; Write-Host(){ echo "$@"; }; Write-Output(){ echo "$@"; }; Set-Content(){ local p="$1"; shift; printf "%s" "$*" > "$p"; }; Get-Content(){ cat "$1"; }; New-Item(){ touch "${@: -1}"; }; Remove-Item(){ rm -rf "$@"; }; ` + command], {
          cwd: WORKDIR,
          env: { PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin", HOME: WORKDIR, NO_COLOR: "1", TERM: "dumb" },
        });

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

  private ensure(): ChildProcessWithoutNullStreams {
    if (this.child && !this.exited) return this.child;
    if (!fs.existsSync(/*turbopackIgnore: true*/ PWSH_PATH)) {
      throw new Error(
        "PowerShell is not installed on this server. Run scripts/install-pwsh.sh.",
      );
    }
    const child = spawn(
      /*turbopackIgnore: true*/ PWSH_PATH,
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

  run(command: string): Promise<ShellResult> {
    if (!HAS_PWSH) {
      // No persistent PowerShell on this host (serverless): run one-shot so the
      // terminal still works when a shell exists, instead of failing outright.
      return runOneShot(command);
    }
    if (this.job) {
      return Promise.reject(
        new Error("A command is still running. Wait for it or stop it first."),
      );
    }
    const child = this.ensure();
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
