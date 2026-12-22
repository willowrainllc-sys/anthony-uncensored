"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Live terminal: xterm.js + fit addon, persistent server pwsh process. */
export function TerminalPanel({ open, onClose, userEmail }: { open: boolean; onClose: () => void; userEmail: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !hostRef.current) return;
    let disposed = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    let cleanup = () => {};
    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
      if (disposed || !hostRef.current) return;
      const term = new Terminal({ cursorBlink: true, fontSize: 13, scrollback: 5000, theme: { background: "#05080f", foreground: "#e6f0ff" } });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      fit.fit();
      term.writeln("PowerShell 7 - live session, real commands and network.");
      term.writeln(`Signed in as ${userEmail} - your isolated workspace.`);
      let since = 0;
      const sendResize = () => fetch("/api/shell", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resize", cols: term.cols, rows: term.rows }) }).catch(() => {});
      void sendResize();
      const onResize = () => { fit.fit(); void sendResize(); };
      window.addEventListener("resize", onResize);
      term.focus();
      let pending = ""; let sending = false;
      const flush = async () => {
        if (sending || !pending) return; sending = true;
        const data = pending; pending = "";
        try { await fetch("/api/shell", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "input", data }) }); } catch {}
        sending = false; void flush();
      };
      const sub = term.onData((data) => { pending += data; void flush(); });
      poll = setInterval(async () => {
        try {
          const res = await fetch(`/api/shell?since=${since}`, { cache: "no-store" });
          if (!res.ok) return;
          const data = await res.json();
          if (data.output) term.write(data.output);
          if (typeof data.seq === "number") since = data.seq;
        } catch {}
      }, 150);
      cleanup = () => { window.removeEventListener("resize", onResize); sub.dispose(); term.dispose(); };
    })();
    return () => { disposed = true; if (poll) clearInterval(poll); cleanup(); };
  }, [open, userEmail]);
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
