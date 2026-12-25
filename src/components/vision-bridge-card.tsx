"use client";
// BRIDGE-1 Vision (Visio) connector card for the Connectors page (Anthony/FreeChat).
// Honest badge from GET /api/bridge/vision; send is signed-in POST, 503 shown as-is.
import { useCallback, useEffect, useState } from "react";

type BridgeStatus = { seated?: boolean; label?: string; peerReachable?: boolean | null; missingEnv?: string[] };

export function VisionBridgeCard() {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [kind, setKind] = useState<"task" | "message">("task");
  const [text, setText] = useState("");
  const [out, setOut] = useState("");
  const refresh = useCallback(async () => {
    try { setStatus(await (await fetch("/api/bridge/vision", { cache: "no-store" })).json()); }
    catch { setStatus({ seated: false, label: "VISION BRIDGE STATUS UNREACHABLE" }); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  async function send() {
    if (!text.trim()) return;
    setOut("Sending to Vision…");
    try {
      const r = await fetch("/api/bridge/vision", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: kind, title: text.slice(0, 80), body: text }) });
      const j = await r.json().catch(() => ({}));
      setOut(j.ok ? `Vision ack: ${j.peer?.ack || "received"}` : `Not sent: ${j.error || `HTTP ${r.status}`}`);
      if (j.ok) setText("");
    } catch (e: any) { setOut(`Not sent: ${e?.message || e}`); }
    refresh();
  }
  const live = !!status?.seated && status?.peerReachable === true;
  return (
    <section aria-label="Vision (Visio) bridge" className="mt-4 rounded-2xl border border-border bg-card/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-foreground">Vision (Visio)</h2>
        <span className={`rounded-full border px-2.5 py-1 text-xs ${live ? "border-brand/40 bg-brand/10 text-brand" : "border-border text-muted-foreground"}`}>
          {status ? status.label : "CHECKING…"}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Send tasks/messages to Vision and receive hers back over the bridge
        (<code>/api/bridge/vision</code> ⇄ <code>/api/bridge/bigthree</code>).
        {status && !status.seated ? <> Seat <code>{(status.missingEnv || []).join(" + ")}</code> env to enable — nothing is faked live.</> : null}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as "task" | "message")}
          className="rounded-xl border border-border bg-card px-2 py-2 text-sm text-foreground" aria-label="Bridge kind">
          <option value="task">Task</option><option value="message">Message</option>
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Task or message for Vision…"
          className="min-w-48 flex-1 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground" />
        <button type="button" onClick={send} className="rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-brand">Send to Vision</button>
        <button type="button" onClick={refresh} className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground">Status</button>
      </div>
      {out ? <p className="mt-2 text-xs text-muted-foreground" role="status">{out}</p> : null}
    </section>
  );
}
