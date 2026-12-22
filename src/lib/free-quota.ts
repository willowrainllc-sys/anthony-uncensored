import "server-only";
import crypto from "crypto";

/** Freemium: 10 free chats/day + 5 free images/day (configurable), then $15/month unlimited. No trial. */
export const FREE_IMAGES_PER_DAY = Math.max(1, Number(process.env.FREE_IMAGES_PER_DAY || 5) || 5);
export const FREE_CHATS_PER_DAY = Math.max(
  1,
  Number(process.env.FREE_CHATS_PER_DAY || 10) || 10,
);
export const QUOTA_COOKIE = "au-free-quota";

function sign(payload: string) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim() || "dev-only";
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

export function todayInTimezone(timezone?: string | null) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export interface QuotaState {
  date: string;
  used: number;
  limit: number;
  remaining: number;
  imagesUsed: number;
  imagesLimit: number;
  imagesRemaining: number;
}

export function readQuota(
  cookieHeader: string | null,
  ownerKey: string,
  timezone?: string | null,
): QuotaState {
  const date = todayInTimezone(timezone);
  let used = 0;
  let imagesUsed = 0;
  const match = (cookieHeader ?? "").match(
    new RegExp(`(?:^|;\\s*)${QUOTA_COOKIE}=([^;]+)`),
  );
  if (match) {
    try {
      const [payloadB, sig] = decodeURIComponent(match[1]).split(".");
      const payload = Buffer.from(payloadB, "base64url").toString("utf8");
      if (sig === sign(payload)) {
        const data = JSON.parse(payload) as { d: string; u: number; i?: number; o: string };
        const ownerHash = crypto.createHash("sha256").update(ownerKey).digest("hex").slice(0, 16);
        if (data.d === date && data.o === ownerHash) { used = Math.max(0, data.u || 0); imagesUsed = Math.max(0, data.i || 0); }
      }
    } catch {
      used = 0; imagesUsed = 0;
    }
  }
  return { date, used, limit: FREE_CHATS_PER_DAY, remaining: Math.max(0, FREE_CHATS_PER_DAY - used), imagesUsed, imagesLimit: FREE_IMAGES_PER_DAY, imagesRemaining: Math.max(0, FREE_IMAGES_PER_DAY - imagesUsed) };
}

export function quotaCookieValue(state: QuotaState, ownerKey: string) {
  const ownerHash = crypto.createHash("sha256").update(ownerKey).digest("hex").slice(0, 16);
  const payload = JSON.stringify({ d: state.date, u: state.used, i: state.imagesUsed, o: ownerHash });
  const value = `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
  return `${QUOTA_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 36}`;
}
