/**
 * Avatar palettes — the whole app recolors to match the chosen character.
 * Each native 3D character owns a palette: primary (buttons/links/ring),
 * soft (gradients/highlights), accent (secondary pop), deep (dark surfaces),
 * and light/dark background tints. Applied as CSS variables on <html> by
 * AvatarPaletteMount; see src/components/avatar-palette.tsx.
 */
export type AvatarPalette = {
  id: string;
  /** main brand color: buttons, links, ring, sidebar primary */
  primary: string;
  /** text on top of primary */
  primaryForeground: string;
  /** lighter partner for gradients + script glow */
  soft: string;
  /** secondary pop color */
  accent: string;
  /** deep shade for dark-mode surfaces */
  deep: string;
  /** "r, g, b" triplet of primary for rgba() glows */
  glowRgb: string;
  /** page background tint, light theme */
  bgLight: string;
  /** page background tint, dark theme */
  bgDark: string;
  /** card tint, dark theme */
  cardDark: string;
  /** muted text tint, dark theme */
  mutedDark: string;
};

export const AVATAR_PALETTES: Record<string, AvatarPalette> = {
  bolt: { id: "bolt", primary: "#1a73e8", primaryForeground: "#ffffff", soft: "#7dd3ff", accent: "#c0d6f2", deep: "#0a2a52", glowRgb: "53, 163, 255", bgLight: "#f6f9ff", bgDark: "#05080f", cardDark: "#0a1322", mutedDark: "#8aa6c9" },
  "alpha-wolf": { id: "alpha-wolf", primary: "#a3e635", primaryForeground: "#0a0f05", soft: "#d9f99d", accent: "#ef4444", deep: "#16240a", glowRgb: "163, 230, 53", bgLight: "#f7fbee", bgDark: "#070a05", cardDark: "#10160b", mutedDark: "#a3b18a" },
  estrella: { id: "estrella", primary: "#ec4899", primaryForeground: "#ffffff", soft: "#f9a8d4", accent: "#a855f7", deep: "#3b0a24", glowRgb: "236, 72, 153", bgLight: "#fdf4f9", bgDark: "#12060d", cardDark: "#1d0b16", mutedDark: "#c99ab2" },
  racer: { id: "racer", primary: "#f43f5e", primaryForeground: "#ffffff", soft: "#fda4af", accent: "#22d3ee", deep: "#380a14", glowRgb: "244, 63, 94", bgLight: "#fff5f6", bgDark: "#120508", cardDark: "#1e0a10", mutedDark: "#c99aa4" },
  nova: { id: "nova", primary: "#8b5cf6", primaryForeground: "#ffffff", soft: "#c4b5fd", accent: "#f472b6", deep: "#22104a", glowRgb: "139, 92, 246", bgLight: "#f8f6ff", bgDark: "#0a0618", cardDark: "#150e2b", mutedDark: "#a99ac9" },
  glitch: { id: "glitch", primary: "#22c55e", primaryForeground: "#04150a", soft: "#86efac", accent: "#e879f9", deep: "#06240f", glowRgb: "34, 197, 94", bgLight: "#f3fbf5", bgDark: "#04100a", cardDark: "#0a1a10", mutedDark: "#8fb89c" },
  king: { id: "king", primary: "#d97706", primaryForeground: "#1c1005", soft: "#fbbf24", accent: "#b45309", deep: "#2b1a05", glowRgb: "217, 119, 6", bgLight: "#fdf8ec", bgDark: "#120b04", cardDark: "#1e150a", mutedDark: "#c4a97e" },
  orbit: { id: "orbit", primary: "#14b8a6", primaryForeground: "#04211d", soft: "#5eead4", accent: "#8b5cf6", deep: "#06302b", glowRgb: "20, 184, 166", bgLight: "#f0fdfa", bgDark: "#04120f", cardDark: "#0a1f1b", mutedDark: "#84b8b0" },
  kenji: { id: "kenji", primary: "#dc2626", primaryForeground: "#ffffff", soft: "#fca5a5", accent: "#f59e0b", deep: "#2b0707", glowRgb: "220, 38, 38", bgLight: "#fdf4f4", bgDark: "#120505", cardDark: "#1e0a0a", mutedDark: "#c29a9a" },
  marina: { id: "marina", primary: "#0891b2", primaryForeground: "#ffffff", soft: "#67e8f9", accent: "#fb7185", deep: "#06303f", glowRgb: "8, 145, 178", bgLight: "#f0fbfd", bgDark: "#041216", cardDark: "#0a1d24", mutedDark: "#82aebc" },
  foxx: { id: "foxx", primary: "#ea580c", primaryForeground: "#ffffff", soft: "#fdba74", accent: "#14b8a6", deep: "#331204", glowRgb: "234, 88, 12", bgLight: "#fdf6f0", bgDark: "#140904", cardDark: "#211209", mutedDark: "#c2a28a" },
  seraph: { id: "seraph", primary: "#38bdf8", primaryForeground: "#082f49", soft: "#bae6fd", accent: "#fbbf24", deep: "#0c2d42", glowRgb: "56, 189, 248", bgLight: "#f4fbff", bgDark: "#060f16", cardDark: "#0c1c28", mutedDark: "#93b4c9" },
};

export function getAvatarPalette(id: string | null | undefined): AvatarPalette | null {
  if (!id) return null;
  return AVATAR_PALETTES[id] ?? null;
}

/** CSS variables for a palette, tuned for the current theme/brand. */
export function avatarPaletteVars(p: AvatarPalette, dark: boolean): Record<string, string> {
  const vars: Record<string, string> = {
    "--av-primary": p.primary,
    "--av-soft": p.soft,
    "--av-accent": p.accent,
    "--av-deep": p.deep,
    "--av-glow-rgb": p.glowRgb,
    "--primary": p.primary,
    "--primary-foreground": p.primaryForeground,
    "--brand": p.primary,
    "--brand-soft": p.soft,
    "--ring": p.primary,
    "--sidebar-primary": p.primary,
    "--sidebar-primary-foreground": p.primaryForeground,
    "--sidebar-ring": p.primary,
    "--script-color": dark ? p.soft : p.primary,
    "--script-glow": `rgba(${p.glowRgb}, 0.55)`,
    "--script-glow-soft": `rgba(${p.glowRgb}, 0.28)`,
    "--chart-1": p.primary,
    "--chart-2": p.soft,
    "--chart-3": p.accent,
    "--border": `rgba(${p.glowRgb}, ${dark ? "0.22" : "0.18"})`,
    "--input": `rgba(${p.glowRgb}, ${dark ? "0.28" : "0.24"})`,
    "--sidebar-border": `rgba(${p.glowRgb}, ${dark ? "0.2" : "0.16"})`,
    "--glass-border": `rgba(${p.glowRgb}, ${dark ? "0.3" : "0.18"})`,
    "--glass-shadow": dark
      ? `0 0 0 1px rgba(0,0,0,0.4) inset, 0 24px 60px -20px rgba(0,0,0,0.8), 0 0 50px -18px rgba(${p.glowRgb}, 0.55)`
      : `0 24px 60px -28px rgba(${p.glowRgb}, 0.35), 0 0 50px -22px rgba(${p.glowRgb}, 0.35)`,
  };
  if (dark) {
    vars["--background"] = p.bgDark;
    vars["--card"] = p.cardDark;
    vars["--popover"] = p.cardDark;
    vars["--sidebar"] = p.bgDark;
    vars["--secondary"] = p.deep;
    vars["--muted"] = p.cardDark;
    vars["--muted-foreground"] = p.mutedDark;
    vars["--accent"] = p.deep;
    vars["--sidebar-accent"] = p.deep;
  } else {
    vars["--background"] = p.bgLight;
    vars["--secondary"] = `rgba(${p.glowRgb}, 0.12)`;
    vars["--muted"] = `rgba(${p.glowRgb}, 0.08)`;
    vars["--accent"] = `rgba(${p.glowRgb}, 0.16)`;
    vars["--sidebar-accent"] = `rgba(${p.glowRgb}, 0.12)`;
  }
  return vars;
}

export const AVATAR_PALETTE_VAR_NAMES = [
  ...new Set([
    ...Object.keys(avatarPaletteVars(AVATAR_PALETTES.bolt, true)),
    ...Object.keys(avatarPaletteVars(AVATAR_PALETTES.bolt, false)),
  ]),
];
