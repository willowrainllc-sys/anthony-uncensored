"use client";
import { useEffect, useState } from "react";
import { AVATAR_KEY, AVATAR_LINEUP, type AvatarCharacter } from "@/lib/avatar-lineup";
import { getAvatarPalette } from "@/lib/avatar-palette";
import { SITE } from "@/lib/branding";
import { LogoMark } from "@/components/brand";

export function saveAvatar(c: AvatarCharacter) {
  try { localStorage.setItem(AVATAR_KEY, c.id); localStorage.removeItem(AVATAR_KEY + "-skipped"); } catch {}
  document.cookie = `au_avatar=${c.id}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent("au-avatar", { detail: c.id }));
  fetch("/api/profile/avatar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id }) }).catch(() => {});
}
export function useAvatarId() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => { try { setId(localStorage.getItem(AVATAR_KEY)); } catch {} };
    read();
    const h = (e: Event) => setId((e as CustomEvent).detail);
    window.addEventListener("au-avatar", h); return () => window.removeEventListener("au-avatar", h);
  }, []);
  return id;
}
export function ProfileAvatar({ size = 36, fallback = "?" }: { size?: number; fallback?: string }) {
  const id = useAvatarId();
  // FreeChat: no face/avatar lineup — live 3D hyper logo only.
  if (SITE.isFreechat) return <span style={{ width: size, height: size, display: "inline-flex" }}><LogoMark className="size-full" /></span>;
  const c = AVATAR_LINEUP.find((a) => a.id === id);
  if (!c) return <span>{fallback}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={c.src} alt={c.name} width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
}
function Grid({ onPick, current }: { onPick: (c: AvatarCharacter) => void; current?: string | null }) {
  return <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">{AVATAR_LINEUP.map((c, i) => {
    const pal = getAvatarPalette(c.id);
    const selected = current === c.id;
    return (
    <button key={c.id} type="button" onClick={() => onPick(c)} aria-label={`Choose ${c.name} — app colors match ${c.name}`}
      className="group overflow-hidden rounded-2xl border-2 text-left transition hover:-translate-y-1 hover:shadow-xl"
      style={{ animation: `au-bob 2.6s ease-in-out ${i * 0.12}s infinite`,
        borderColor: selected && pal ? pal.primary : "rgba(255,255,255,0.15)",
        boxShadow: selected && pal ? `0 0 0 2px rgba(${pal.glowRgb},0.5), 0 12px 32px -12px rgba(${pal.glowRgb},0.65)` : undefined }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.src} alt={c.name} className="aspect-square w-full object-cover transition duration-300 group-hover:scale-110" loading="lazy" />
      <span className="block bg-black/70 px-2 py-1.5"><b className="block text-xs text-white">{c.name}</b><span className="block truncate text-[10px] text-white/60">{c.desc}</span>
      {pal ? <span className="mt-1 flex gap-1" aria-hidden="true">{[pal.primary, pal.soft, pal.accent].map((hex) => (
        <span key={hex} className="h-2.5 w-2.5 rounded-full border border-white/30" style={{ background: hex }} />))}</span> : null}</span>
    </button>); })}<style>{`@keyframes au-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}`}</style></div>;
}
export function AvatarPickerSection() {
  const current = useAvatarId(); const [msg, setMsg] = useState("");
  if (SITE.isFreechat) return <section className="mt-6 rounded-2xl border border-border bg-card/60 p-4"><h2 className="text-sm font-bold">FreeChat hyper logo</h2><p className="mb-3 mt-1 text-xs text-muted-foreground">No face, no character lineup — FreeChat identity is the live 3D hyper logo.</p><div className="flex justify-center py-2"><LogoMark className="size-24" /></div></section>;
  return <section className="mt-6 rounded-2xl border border-border bg-card/60 p-4">
    <h2 className="text-sm font-bold">Profile pic — pick your 3D character</h2>
    <p className="mb-3 mt-1 text-xs text-muted-foreground">Native lineup. Tap one — it saves to your profile and the whole app recolors to match your character.</p>
    <Grid current={current} onPick={(c) => { saveAvatar(c); setMsg(`${c.name} saved ✓ App colors now match ${c.name}`); }} />
    {msg ? <p className="mt-3 text-xs font-semibold" style={{ color: "var(--av-primary, #10b981)" }}>{msg}</p> : null}
  </section>;
}
export function AvatarStartup() {
  const [open, setOpen] = useState(false); const [brand, setBrand] = useState("Anthony Uncensored");
  useEffect(() => {
    if (SITE.isFreechat) return; // lineup is Anthony Uncensored only
    try {
      if (localStorage.getItem(AVATAR_KEY) || localStorage.getItem(AVATAR_KEY + "-skipped")) return;
    } catch { return; }
    setBrand(document.documentElement.dataset.brand === "freechat" ? "FreeChat Uncensored" : "Anthony Uncensored");
    const t = setTimeout(() => setOpen(true), 700); return () => clearTimeout(t);
  }, []);
  if (!open) return null;
  return <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label="Choose your profile character">
    <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/15 bg-neutral-950 p-5 shadow-2xl">
      <p className="text-[11px] font-bold uppercase tracking-[0.25em]" style={{ color: "var(--av-primary, #34d399)" }}>{brand}</p>
      <h2 className="mt-1 text-2xl font-black text-white">Pick your profile pic 🎭</h2>
      <p className="mb-4 mt-1 text-sm text-white/60">Choose a cool 3D character to rep you — the app colors change to match them. Change anytime in Profile.</p>
      <Grid onPick={(c) => { saveAvatar(c); setOpen(false); }} />
      <button type="button" className="mt-4 w-full rounded-xl border border-white/20 py-2.5 text-sm font-semibold text-white/80"
        onClick={() => { try { localStorage.setItem(AVATAR_KEY + "-skipped", "1"); } catch {} setOpen(false); }}>Skip for now</button>
    </div></div>;
}
