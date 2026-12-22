import "server-only";
import { cookies } from "next/headers";

export interface UserSettings {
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
export const DEFAULT_SETTINGS: UserSettings = {
  shareLocation: false, style: "Professional", warmth: 50, enthusiasm: 50,
  headersLists: 50, emoji: 20, customInstructions: "",
};
const COOKIE = "au-settings";
const clamp = (n: unknown, d: number) => Math.min(100, Math.max(0, Number(n) || d));

export async function readSettings(): Promise<UserSettings> {
  try {
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) };
  } catch { return DEFAULT_SETTINGS; }
}

export async function writeSettings(input: Partial<UserSettings>): Promise<UserSettings> {
  const settings: UserSettings = {
    shareLocation: Boolean(input.shareLocation),
    latitude: input.shareLocation ? Number(input.latitude) || undefined : undefined,
    longitude: input.shareLocation ? Number(input.longitude) || undefined : undefined,
    style: String(input.style || "Professional").slice(0, 40),
    warmth: clamp(input.warmth, 50),
    enthusiasm: clamp(input.enthusiasm, 50),
    headersLists: clamp(input.headersLists, 50),
    emoji: clamp(input.emoji, 20),
    customInstructions: String(input.customInstructions || "").slice(0, 2000),
  };
  (await cookies()).set(COOKIE, Buffer.from(JSON.stringify(settings)).toString("base64url"), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  return settings;
}

export function settingsPrompt(s: UserSettings) {
  const parts = [
    `Style/tone: ${s.style}. Warmth ${s.warmth}/100, enthusiasm ${s.enthusiasm}/100, headers & lists ${s.headersLists}/100, emoji ${s.emoji}/100.`,
  ];
  if (s.customInstructions.trim()) parts.push(`User custom instructions: ${s.customInstructions.trim()}`);
  if (s.shareLocation && s.latitude && s.longitude) {
    parts.push(`User opted in to share location: latitude ${s.latitude.toFixed(3)}, longitude ${s.longitude.toFixed(3)}. Use it for nearby places/area answers.`);
  }
  return parts.join("\n");
}
