"use client";
import { useEffect } from "react";
import { AVATAR_KEY } from "@/lib/avatar-lineup";
import { AVATAR_PALETTE_VAR_NAMES, avatarPaletteVars, getAvatarPalette } from "@/lib/avatar-palette";

/**
 * Recolors the whole app to match the chosen avatar character.
 * Reads the saved character (localStorage, cookie fallback), listens for
 * picker changes ("au-avatar"), cross-tab storage, and light/dark flips,
 * then sets the palette as CSS variables on <html>. No character picked =
 * stock brand colors (Anthony blue/silver, FreeChat black/lime).
 */
export function applyAvatarPalette(id: string | null) {
  const root = document.documentElement;
  const palette = getAvatarPalette(id);
  if (!palette) {
    delete root.dataset.avatar;
    for (const name of AVATAR_PALETTE_VAR_NAMES) root.style.removeProperty(name);
    return;
  }
  const dark = root.classList.contains("dark") || root.dataset.brand === "freechat";
  root.dataset.avatar = palette.id;
  const vars = avatarPaletteVars(palette, dark);
  for (const name of AVATAR_PALETTE_VAR_NAMES) {
    if (vars[name]) root.style.setProperty(name, vars[name]);
    else root.style.removeProperty(name);
  }
}

function readSavedAvatar(): string | null {
  try {
    const local = localStorage.getItem(AVATAR_KEY);
    if (local) return local;
  } catch {}
  const match = document.cookie.match(/(?:^|;\s*)au_avatar=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function AvatarPaletteMount() {
  useEffect(() => {
    let current = readSavedAvatar();
    applyAvatarPalette(current);
    const onAvatar = (e: Event) => {
      current = (e as CustomEvent).detail ?? readSavedAvatar();
      applyAvatarPalette(current);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === AVATAR_KEY) {
        current = e.newValue;
        applyAvatarPalette(current);
      }
    };
    window.addEventListener("au-avatar", onAvatar);
    window.addEventListener("storage", onStorage);
    // Light/dark (next-themes toggles .dark on <html>) needs the other tint set.
    const observer = new MutationObserver(() => applyAvatarPalette(current));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("au-avatar", onAvatar);
      window.removeEventListener("storage", onStorage);
      observer.disconnect();
    };
  }, []);
  return null;
}
