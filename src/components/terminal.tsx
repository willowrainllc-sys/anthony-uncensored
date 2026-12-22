"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * Live terminal: xterm.js frontend with local echo and a client-rendered
 * prompt; each submitted line executes in real PowerShell Core on the
 * server via POST /api/shell (stateless, so serverless instance changes
 * cannot lose the session). Typing never waits on the network.
 */
export function TerminalPanel({ open, onClose, userEmail }: { open: boolean; onClose: () => void; userEmail: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !hostRef.current) return;
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
      if (disposed || !hostRef.current) return;
      const term = new Terminal({ cursorBlink: true, fontSize: 13, scrollback: 5000, theme: { background: "#05080f", foreground: "#e6f0ff" } });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      fit.fit();
      term.writeln("PowerShell 7 - real commands and network, executed server-side.");
      term.writeln(`Signed in as ${userEmail} - your isolated workspace.`);
      term.writeln("Try: Get-Date, Get-ChildItem, echo hello, Invoke-WebRequest https://example.com");

      let cwd = "~";
      let line = "";
      let running = false;
      let controller: AbortController | null = null;
      const history: string[] = [];
      let historyIndex = -1;

      const prompt = () => term.write(`PS ${cwd}> `);
      // Learn the persisted cwd, but never block the prompt on it.
      prompt();
      fetch("/api/shell", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.cwd && d.cwd !== cwd && !line && !running) {
            cwd = d.cwd;
            term.write(`\r\x1b[KPS ${cwd}> `);
          }
        })
        .catch(() => {});

      const onResize = () => fit.fit();
      window.addEventListener("resize", onResize);
      term.focus();

      const run = async (command: string) => {
        running = true;
        controller = new AbortController();
        try {
          const res = await fetch("/api/shell", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ command }),
            signal: controller.signal,
          });
          const data = await res.json().catch(() => null);
          const output = typeof data?.output === "string" ? data.output : data?.error || "";
          if (output) {
            for (const outLine of output.replace(/\r\n/g, "\n").split("\n")) term.writeln(outLine);
          }
          if (typeof data?.cwd === "string" && data.cwd) cwd = data.cwd;
        } catch (error) {
          if ((error as Error).name === "AbortError") term.writeln("^C");
          else term.writeln(`Request failed: ${(error as Error).message}`);
        } finally {
          running = false;
          controller = null;
          prompt();
        }
      };

      const redrawLine = () => {
        term.write(`\r\x1b[KPS ${cwd}> ${line}`);
      };

      const sub = term.onData((data) => {
        for (const ch of data) {
          if (ch === "\x03") { // Ctrl+C
            if (running) controller?.abort();
            else { line = ""; term.write("^C\r\n"); prompt(); }
          } else if (ch === "\x04") { // Ctrl+D
            if (!running && !line) onClose();
          } else if (ch === "\x0c") { // Ctrl+L
            term.clear();
            redrawLine();
          } else if (ch === "\r" || ch === "\n") {
            if (running) continue;
            const command = line;
            line = "";
            historyIndex = -1;
            term.write("\r\n");
            if (!command.trim()) { prompt(); continue; }
            if (command.trim() === "clear" || command.trim() === "cls") {
              term.clear(); prompt(); continue;
            }
            history.unshift(command);
            void run(command);
          } else if (ch === "\x7f" || ch === "\b") {
            if (!running && line.length) { line = line.slice(0, -1); term.write("\b \b"); }
          } else if (ch === "\x1b") {
            // Escape sequences (arrows etc.) arrive as one onData chunk;
            // handled below via the full chunk, ignore single ESC here.
          } else if (ch >= " ") {
            if (!running) { line += ch; term.write(ch); }
          }
        }
        // Arrow-up/down history (escape sequences).
        if (!running && data === "\x1b[A") {
          if (historyIndex < history.length - 1) {
            historyIndex += 1;
            line = history[historyIndex] ?? "";
            redrawLine();
          }
        } else if (!running && data === "\x1b[B") {
          if (historyIndex > 0) {
            historyIndex -= 1;
            line = history[historyIndex] ?? "";
          } else {
            historyIndex = -1;
            line = "";
          }
          redrawLine();
        }
      });
      cleanup = () => { window.removeEventListener("resize", onResize); sub.dispose(); controller?.abort(); term.dispose(); };
    })();
    return () => { disposed = true; cleanup(); };
  }, [open, userEmail, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#05080f] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <p className="text-sm font-medium">PowerShell - live terminal</p>
        <button type="button" aria-label="Close terminal" onClick={onClose} className="rounded-lg border border-white/15 p-2"><X className="size-4" /></button>
      </div>
      <div ref={hostRef} className="min-h-0 flex-1 p-2" />
    </div>
  );
}
