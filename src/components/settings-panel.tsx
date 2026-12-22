"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Settings {
  shareLocation: boolean;
  latitude?: number;
  longitude?: number;
  style: string;
  warmth: number;
  enthusiasm: number;
  headersLists: number;
  emoji: number;
  customInstructions: string;
}
const DEFAULTS: Settings = { shareLocation: false, style: "Professional", warmth: 50, enthusiasm: 50, headersLists: 50, emoji: 20, customInstructions: "" };

export function SettingsPanel() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(d => { if (d?.settings) setS({ ...DEFAULTS, ...d.settings }); }).catch(() => {});
  }, []);
  async function save(next: Settings) {
    setS(next);
    const res = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    if (res.ok) toast.success("Settings saved."); else toast.error("Could not save settings.");
  }
  function toggleLocation(on: boolean) {
    if (!on) { void save({ ...s, shareLocation: false, latitude: undefined, longitude: undefined }); return; }
    if (!navigator.geolocation) { toast.error("Geolocation is not available in this browser."); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => void save({ ...s, shareLocation: true, latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => toast.error("Location permission was not granted."),
    );
  }
  const slider = (label: string, key: "warmth" | "enthusiasm" | "headersLists" | "emoji") => (
    <label className="block text-sm">
      <span className="flex justify-between"><span>{label}</span><span className="text-muted-foreground">{s[key]}</span></span>
      <input type="range" min={0} max={100} value={s[key]} onChange={e => setS({ ...s, [key]: Number(e.target.value) })} onMouseUp={() => void save(s)} onTouchEnd={() => void save(s)} className="w-full" />
    </label>
  );
  return (
    <div className="mt-6 space-y-6 text-left">
      <section>
        <h2 className="font-display text-sm font-semibold uppercase tracking-wide">Location</h2>
        <label className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span>Share my location for nearby places and area answers</span>
          <input type="checkbox" checked={s.shareLocation} onChange={e => toggleLocation(e.target.checked)} className="size-5 shrink-0" />
        </label>
        <p className="mt-1 text-xs text-muted-foreground">Opt-in only. Uses your browser location permission; turn it off anytime.</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wide">Personality</h2>
        <label className="block text-sm">Style / tone
          <select value={s.style} onChange={e => void save({ ...s, style: e.target.value })} className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2.5">
            {["Professional", "Friendly", "Casual", "Direct", "Playful", "Formal"].map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        {slider("Warmth", "warmth")}
        {slider("Enthusiasm", "enthusiasm")}
        {slider("Headers & lists", "headersLists")}
        {slider("Emoji", "emoji")}
        <label className="block text-sm">Custom instructions
          <textarea value={s.customInstructions} onChange={e => setS({ ...s, customInstructions: e.target.value })} rows={4} placeholder="How should your assistant respond?" className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2.5" />
        </label>
        <button type="button" onClick={() => void save(s)} className="brand-btn min-h-10 rounded-lg px-4 text-sm font-semibold">Save personality</button>
      </section>
    </div>
  );
}
