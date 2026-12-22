"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  Loader2,
  RotateCcw,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Line {
  id: number;
  kind: "input" | "output" | "error" | "note";
  text: string;
  cwd?: string;
  durationMs?: number;
}

interface ShellResponse {
  command?: string;
  output?: string;
  cwd?: string;
  exitCode?: number;
  truncated?: boolean;
  durationMs?: number;
  error?: string;
}

const PROMPT = "PS";

let nextId = 1;

export function TerminalPanel({
  open,
  onClose,
  userEmail,
}: {
  open: boolean;
  onClose: () => void;
  userEmail: string;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [cwd, setCwd] = useState<string>("/home/user/project");
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const append = useCallback((line: Omit<Line, "id">) => {
    setLines((current) => [...current, { ...line, id: nextId++ }]);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || lines.length > 0) return;
    void fetch("/api/shell", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (data: {
          workdir?: string;
          installed?: boolean;
          backend?: "pwsh" | "bash" | "none";
        } | null) => {
          if (data?.workdir) setCwd(data.workdir);
          const backend = data?.backend;
          if (backend === "pwsh") {
            append({
              kind: "note",
              text:
                "PowerShell 7 · running in this project's sandbox. Type a command and press Enter. Up/Down recalls history.",
            });
          } else if (backend === "bash") {
            append({
              kind: "note",
              text:
                "Bash · PowerShell isn't installed on this host, so commands run in a fresh bash shell (no state kept between commands).",
            });
          } else if (data && data.installed === false) {
            append({
              kind: "error",
              text:
                "This server has no shell available. Install PowerShell (scripts/install-pwsh.sh) or host the app where bash exists.",
            });
          }
        },
      )
      .catch(() => {
        /* status is advisory only */
      });
  }, [append, lines.length, open]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [lines, running]);

  const run = useCallback(
    async (command: string) => {
      const trimmed = command.trim();
      if (!trimmed || running) return;

      append({ kind: "input", text: trimmed, cwd });
      setHistory((current) =>
        current[current.length - 1] === trimmed
          ? current
          : [...current, trimmed].slice(-100),
      );
      setHistoryIndex(null);
      setInput("");
      setRunning(true);

      try {
        const response = await fetch("/api/shell", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: trimmed }),
        });
        const data = (await response.json()) as ShellResponse;
        if (!response.ok) {
          append({ kind: "error", text: data.error ?? "Command failed." });
          return;
        }
        if (data.cwd) setCwd(data.cwd);
        if (data.output?.trim()) {
          append({
            kind: data.exitCode === 0 ? "output" : "error",
            text: data.output.trimEnd(),
            durationMs: data.durationMs,
          });
        } else if (data.exitCode !== 0) {
          append({ kind: "error", text: "(no output, exit code 1)" });
        }
        if (data.truncated) {
          append({ kind: "note", text: "Output was truncated." });
        }
      } catch (error) {
        append({ kind: "error", text: (error as Error).message });
      } finally {
        setRunning(false);
        inputRef.current?.focus();
      }
    },
    [append, cwd, running],
  );

  const restart = useCallback(async () => {
    setRunning(true);
    try {
      await fetch("/api/shell", { method: "DELETE" });
      setLines([]);
      setCwd("/home/user/project");
      append({ kind: "note", text: "Session restarted." });
    } catch {
      append({ kind: "error", text: "Could not restart the session." });
    } finally {
      setRunning(false);
      inputRef.current?.focus();
    }
  }, [append]);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void run(input);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (history.length === 0) return;
      const index =
        historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(index);
      setInput(history[index]);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex === null) return;
      const index = historyIndex + 1;
      if (index >= history.length) {
        setHistoryIndex(null);
        setInput("");
        return;
      }
      setHistoryIndex(index);
      setInput(history[index]);
      return;
    }
    if (event.key === "l" && event.ctrlKey) {
      event.preventDefault();
      setLines([]);
    }
  }

  return (
    <>
      {open ? (
        <div
          aria-hidden
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      ) : null}

      <aside
        aria-label="PowerShell terminal"
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-background transition-transform duration-200",
          "sm:w-[min(34rem,92vw)] lg:static lg:z-auto lg:w-[26rem] lg:translate-x-0 lg:transition-none",
          open ? "translate-x-0" : "translate-x-full lg:hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] lg:pt-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-md bg-brand/15 text-brand">
              <TerminalIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-foreground">
                PowerShell
              </p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {cwd}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void restart()}
              disabled={running}
              aria-label="Restart session"
              className="size-9"
            >
              <RotateCcw className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close terminal"
              className="size-9 lg:hidden"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 font-mono text-[12.5px] leading-relaxed"
          aria-live="polite"
        >
          {lines.map((line) => (
            <div key={line.id} className="mb-1.5">
              {line.kind === "input" ? (
                <p className="break-words text-brand-soft">
                  <span className="mr-1.5 select-none text-brand/60">
                    {PROMPT} {line.cwd ? shortPath(line.cwd) : "~"}
                    <ChevronRight className="mx-0.5 inline size-3" />
                  </span>
                  <span className="text-foreground">{line.text}</span>
                </p>
              ) : (
                <pre
                  className={cn(
                    "whitespace-pre-wrap break-words",
                    line.kind === "error"
                      ? "text-red-300"
                      : line.kind === "note"
                        ? "text-muted-foreground italic"
                        : "text-foreground/80",
                  )}
                >
                  {line.text}
                </pre>
              )}
            </div>
          ))}

          {running ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Running…
            </p>
          ) : null}
        </div>

        <div className="border-t border-border bg-muted/60 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2 font-mono text-[12.5px]">
            <span className="shrink-0 select-none text-brand/70">
              {PROMPT}
              <ChevronRight className="mx-0.5 inline size-3" />
            </span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="Command"
              placeholder={running ? "Waiting for the command to finish…" : "Get-ChildItem"}
              disabled={running}
              className="min-w-0 flex-1 bg-transparent text-foreground caret-brand outline-none placeholder:text-muted-foreground/60"
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void run(input)}
              disabled={running || !input.trim()}
              aria-label="Run command"
              className="h-8 px-2 text-xs text-brand hover:bg-brand/15 hover:text-brand-soft"
            >
              Run
            </Button>
          </div>
          <p className="mt-1 truncate text-[10px] text-muted-foreground">
            Signed in as {userEmail} · commands run only in this project sandbox
          </p>
        </div>
      </aside>
    </>
  );
}

function shortPath(path: string) {
  if (path === "/home/user/project") return "project";
  const parts = path.split("/").filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : "/";
}
