"use client";
import { BrandLockup } from "@/components/brand";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Device { id: string; name: string; pairedAt: string; status: string }

export default function RemotePage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [code, setCode] = useState("");
  useEffect(() => { fetch("/api/remote").then(r => r.ok ? r.json() : null).then(d => { if (d?.devices) setDevices(d.devices); }).catch(() => {}); }, []);
  async function pair() {
    const res = await fetch("/api/remote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pair" }) });
    const data = await res.json();
    if (data.code) setCode(data.code); else toast.error(data.error || "Sign in first.");
  }
  async function confirmDesktop() {
    const res = await fetch("/api/remote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm-desktop", name: "My desktop" }) });
    const data = await res.json();
    if (data.device) { setDevices(d => [...d, data.device]); toast.success("Desktop added — awaiting companion connection."); }
    else toast.error(data.error || "Sign in first.");
  }
  async function revoke(id: string) {
    await fetch("/api/remote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", id }) });
    setDevices(d => d.filter(x => x.id !== id));
  }
  const downloadUrl = typeof window !== "undefined" ? `${window.location.origin}/remote` : "/remote";
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <a href="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">← Back to chat</a>
      <BrandLockup compact className="mb-4 text-sm" />
      <h1 className="font-display text-2xl font-bold">Remote</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Set up the desktop companion to control your desktop app/computer and build software from here.
        Sign in with the same account on desktop. Remote terminal/files/tasks run over a secure connection
        (WebSocket, or Tailscale if you use it) once the companion is paired.
      </p>
      <p className="mt-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
        Honest status: companion pairing is not verified until your desktop companion connects back with the pairing code.
      </p>
      <div className="mt-6 grid gap-2">
        <button onClick={pair} className="brand-btn min-h-11 rounded-lg px-4 font-semibold">Get pairing code</button>
        {code ? <p className="text-center font-mono text-2xl tracking-widest">{code}</p> : null}
        <button onClick={confirmDesktop} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">I&apos;m signed in on desktop</button>
        <a href={`mailto:?subject=${encodeURIComponent("Desktop companion download")}&body=${encodeURIComponent(`Download the desktop companion and pair it here: ${downloadUrl}`)}`} className="flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold">Email me download link</a>
      </div>
      <h2 className="mt-8 font-display text-sm font-semibold uppercase tracking-wide">Download companion</h2>
      <div className="mt-2 grid gap-2 text-sm">
        <a className="rounded-lg border border-border p-3" href="/companion/companion.ps1" download>Windows — companion.ps1 (PowerShell)</a>
        <a className="rounded-lg border border-border p-3" href="/companion/companion.sh" download>macOS / Linux — companion.sh</a>
      </div>
      <h2 className="mt-8 font-display text-sm font-semibold uppercase tracking-wide">Your devices</h2>
      {devices.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No devices paired yet.</p> : devices.map(d => (
        <div key={d.id} className="mt-2 flex items-center justify-between rounded-lg border border-border p-3 text-sm">
          <span>{d.name}<span className="block text-xs text-muted-foreground">{d.status} · {new Date(d.pairedAt).toLocaleString()}</span></span>
          <button onClick={() => revoke(d.id)} className="text-sm font-semibold text-destructive">Revoke</button>
        </div>
      ))}
    </main>
  );
}
