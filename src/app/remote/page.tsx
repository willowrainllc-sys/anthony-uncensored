"use client";
import { BrandLockup } from "@/components/brand";
import { SITE } from "@/lib/branding";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

interface RemoteCommand {
  id: string; type: string; status: string; result?: string; queuedAt: string;
}
interface Device {
  id: string; name: string; kind: string; pairedAt: string;
  lastSeen: string; status: string; commands: RemoteCommand[];
}

/** Distinct per-brand look: Anthony blue/silver glass, FreeChat black/lime square/mono. */
const accent = SITE.isFreechat
  ? "bg-lime-400 text-black hover:bg-lime-300"
  : "bg-blue-600 text-white hover:bg-blue-500";
const card = SITE.isFreechat
  ? "rounded-none border-lime-400/40 bg-[#111112]"
  : "rounded-2xl border-blue-300/40 bg-blue-600/5";
const heading = SITE.isFreechat ? "font-mono uppercase tracking-widest text-lime-400" : "font-display";

export default function RemotePage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [code, setCode] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [url, setUrl] = useState("https://example.com");

  const load = useCallback(async () => {
    const res = await fetch("/api/remote", { cache: "no-store" });
    if (!res.ok) { setSignedIn(false); return; }
    const data = await res.json();
    setSignedIn(true);
    setDevices(data.devices ?? []);
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [load]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/remote", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  }

  async function pair() {
    const { data } = await post({ action: "pair" });
    if (data.code) { setCode(data.code); toast.success("Code ready — enter it in the extension/companion within 10 minutes."); }
    else toast.error(data.error || "Sign in first.");
  }

  async function command(device: Device, type: string, args: Record<string, unknown> = {}) {
    const { res, data } = await post({ action: "command", deviceId: device.id, type, args });
    if (!res.ok) { toast.error(data.error || "Could not queue command."); return; }
    toast.success(`${type} queued for ${device.name}`);
    await load();
  }

  async function revoke(id: string) {
    await post({ action: "revoke", id });
    await load();
  }

  const downloadUrl = typeof window !== "undefined" ? `${window.location.origin}/remote` : "/remote";
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <a href="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">← Back to chat</a>
      <BrandLockup compact className="mb-4 text-sm" />
      <h1 className={cn("text-2xl font-bold", heading)}>Remote</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Pair your browser (extension) or desktop (companion) with your {SITE.name} account,
        then queue commands here — open pages, read tabs, page text, screenshots — and watch
        results come back. Only you can queue; revoke a device anytime and its token dies instantly.
      </p>
      <p className={cn("mt-2 border p-3 text-xs text-muted-foreground", card)}>
        Honest status: pairing/control is verified when your device shows <b>online</b> below and a
        Ping returns. The relay is in-memory per server instance for now — after a server restart
        you may need a fresh pairing code. Chrome Web Store listing is not published yet;
        install via Load unpacked.
      </p>
      {signedIn === false && (
        <p className="mt-4 text-sm"><a className="font-semibold underline" href="/auth/sign-in">Sign in</a> to pair a device.</p>
      )}

      <h2 className={cn("mt-8 text-sm font-semibold uppercase tracking-wide", heading)}>1 · Install</h2>
      <div className="mt-2 grid gap-2 text-sm">
        <a className={cn("border p-3 font-medium", card)} href="/api/companion/extension.zip" download>
          Browser extension (.zip) — Chrome / Edge / Brave, Load unpacked at chrome://extensions
        </a>
        <a className={cn("border p-3", card)} href="/companion/companion.ps1" download>Windows desktop — companion.ps1 (PowerShell)</a>
        <a className={cn("border p-3", card)} href="/companion/companion.sh" download>macOS / Linux desktop — companion.sh</a>
        <a className={cn("border p-3", card)} href="/companion/README.md" target="_blank" rel="noreferrer">Install + pairing instructions</a>
        <a href={`mailto:?subject=${encodeURIComponent(`${SITE.name} companion download`)}&body=${encodeURIComponent(`Download the companion and pair it here: ${downloadUrl}`)}`}
          className="flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold">
          Email me download link
        </a>
      </div>

      <h2 className={cn("mt-8 text-sm font-semibold uppercase tracking-wide", heading)}>2 · Pair</h2>
      <div className="mt-2 grid gap-2">
        <button onClick={pair} className={cn("min-h-11 rounded-lg px-4 font-semibold", accent)}>Get pairing code</button>
        {code ? (
          <p className="text-center font-mono text-3xl tracking-[0.3em]" aria-label={`Pairing code ${code}`}>{code}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">One-time code, expires in 10 minutes. Enter it in the extension popup or companion script.</p>
      </div>

      <h2 className={cn("mt-8 text-sm font-semibold uppercase tracking-wide", heading)}>3 · Your devices</h2>
      {devices.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No devices paired yet.</p>
      ) : devices.map((d) => (
        <div key={d.id} className={cn("mt-3 border p-3 text-sm", card)}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="font-medium">{d.name}</span>{" "}
              <span className={d.status === "online" ? "font-semibold text-emerald-500" : "text-muted-foreground"}>
                ● {d.status}
              </span>
              <span className="block text-xs text-muted-foreground">
                {d.kind} · paired {new Date(d.pairedAt).toLocaleString()} · last seen {new Date(d.lastSeen).toLocaleTimeString()}
              </span>
            </span>
            <button onClick={() => revoke(d.id)} className="text-sm font-semibold text-destructive">Revoke</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => command(d, "ping")} className="min-h-10 rounded-md border px-3 text-xs font-semibold">Ping</button>
            <button onClick={() => command(d, "get_tabs")} className="min-h-10 rounded-md border px-3 text-xs font-semibold">Get tabs</button>
            <button onClick={() => command(d, "get_page_text")} className="min-h-10 rounded-md border px-3 text-xs font-semibold">Page text</button>
            <button onClick={() => command(d, "screenshot")} className="min-h-10 rounded-md border px-3 text-xs font-semibold">Screenshot</button>
          </div>
          <div className="mt-2 flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL to open"
              className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" />
            <button onClick={() => command(d, "open_url", { url })} className={cn("min-h-10 shrink-0 rounded-md px-3 text-xs font-semibold", accent)}>
              Open URL
            </button>
          </div>
          {d.commands.length > 0 && (
            <ul className="mt-3 space-y-2">
              {[...d.commands].reverse().map((c) => (
                <li key={c.id} className="rounded-md bg-muted/50 p-2 text-xs">
                  <span className="font-mono font-semibold">{c.type}</span> · {c.status}
                  {c.result && (c.result.startsWith("data:image")
                    ? // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.result} alt="Remote screenshot" className="mt-2 w-full rounded" />
                    : <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words">{c.result.slice(0, 4000)}</pre>)}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </main>
  );
}
