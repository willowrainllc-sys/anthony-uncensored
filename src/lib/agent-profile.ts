import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import { SITE } from "./branding";

/**
 * Agent profile + agent mail (own Anthony/FreeChat design).
 *
 * What is real today:
 * - Each signed-in user claims an agent handle + sender name; the claim is
 *   kept in a signed, owner-bound httpOnly cookie so it survives restarts.
 * - Delegate/forward/control preferences and the agent inbox live in a
 *   per-instance in-memory store (same honest limit as notifications):
 *   a cold restart can drop inbox rows, never the claimed address.
 * - Sending uses Resend only when RESEND_API_KEY is seated AND
 *   AGENT_MAIL_DOMAIN is set to a domain verified there; receiving needs
 *   AGENT_MAIL_INBOUND_SECRET + a provider inbound webhook pointed at
 *   POST /api/agent/inbound. Until then the UI says mail is not live yet
 *   and nothing pretends an email was sent or received.
 */

export interface AgentMailPrefs {
  /** Forward a copy of agent mail to the owner's own email. */
  forwardToOwner: boolean;
  /** Agent may draft replies; owner approves before anything sends. */
  delegateDrafts: boolean;
  /** Agent may send on its own. Off by default; owner control. */
  delegateSend: boolean;
  /** Pause the mailbox: inbound is held, outbound refused. */
  paused: boolean;
}

export interface AgentProfile {
  handle: string;
  senderName: string;
  address: string;
  createdAt: string;
  prefs: AgentMailPrefs;
}

export interface AgentMailMessage {
  id: string;
  direction: "in" | "out";
  from: string;
  to: string;
  subject: string;
  body: string;
  at: string;
  status: "received" | "held" | "sent" | "draft";
}

const COOKIE = "au-agent-profile";
const RESERVED = new Set([
  "admin", "support", "help", "noreply", "no-reply", "postmaster", "abuse",
  "security", "billing", "info", "hello", "team", "root", "system",
  "anthony", "freechat", "selena", "alpha", "omega", "ghost",
]);

export function mailDomain(): string {
  return (
    process.env.AGENT_MAIL_DOMAIN?.trim().toLowerCase() ||
    (SITE.isFreechat ? "freechatuncensored.com" : "anthonyuncensored.com")
  );
}

export function mailSendLive(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.AGENT_MAIL_DOMAIN?.trim());
}

export function mailReceiveLive(): boolean {
  return Boolean(process.env.AGENT_MAIL_INBOUND_SECRET?.trim());
}

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").replace(/^[._-]+|[._-]+$/g, "");
}

export function validateHandle(handle: string): string | null {
  if (handle.length < 3 || handle.length > 32) return "Handle must be 3–32 characters.";
  if (!/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(handle)) return "Use letters, numbers, dots, dashes or underscores.";
  if (RESERVED.has(handle)) return "That handle is reserved — pick another.";
  return null;
}

function signingKey(): Buffer | null {
  const secret =
    process.env.CONNECTORS_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "";
  if (!secret) return null;
  return crypto.createHash("sha256").update(`agent-profile:${secret}`).digest();
}

function ownerStamp(ownerKey: string): string {
  return crypto.createHash("sha256").update(ownerKey).digest("base64url").slice(0, 22);
}

interface CookiePayload extends AgentProfile {
  owner: string;
}

export async function readAgentProfile(ownerKey: string): Promise<AgentProfile | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  const key = signingKey();
  if (!body || !sig || !key) return null;
  const expected = crypto.createHmac("sha256", key).update(body).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as CookiePayload;
    if (payload.owner !== ownerStamp(ownerKey)) return null;
    const { owner: _owner, ...profile } = payload;
    return profile;
  } catch {
    return null;
  }
}

export async function writeAgentProfile(ownerKey: string, profile: AgentProfile): Promise<boolean> {
  const key = signingKey();
  if (!key) return false;
  const payload: CookiePayload = { ...profile, owner: ownerStamp(ownerKey) };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(body).digest("base64url");
  (await cookies()).set(COOKIE, `${body}.${sig}`, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return true;
}

export function defaultPrefs(): AgentMailPrefs {
  return { forwardToOwner: true, delegateDrafts: true, delegateSend: false, paused: false };
}

/** Per-instance inbox + presence. Honest limit: cold restart drops rows. */
const inboxes = new Map<string, AgentMailMessage[]>();
const presence = new Map<string, number>();

export function touchPresence(ownerKey: string): void {
  presence.set(ownerKey, Date.now());
}

export function isOnline(ownerKey: string): boolean {
  return Date.now() - (presence.get(ownerKey) ?? 0) < 90_000;
}

export function listMail(ownerKey: string): AgentMailMessage[] {
  return [...(inboxes.get(ownerKey) ?? [])].sort((a, b) => b.at.localeCompare(a.at));
}

export function addMail(ownerKey: string, msg: Omit<AgentMailMessage, "id" | "at">): AgentMailMessage {
  const full: AgentMailMessage = {
    ...msg, id: crypto.randomUUID(), at: new Date().toISOString(),
  };
  const rows = inboxes.get(ownerKey) ?? [];
  rows.push(full);
  inboxes.set(ownerKey, rows.slice(-100));
  return full;
}

/** Find owner inbox by claimed address (inbound webhook routing, best effort). */
const addressOwners = new Map<string, string>();
export function registerAddress(address: string, ownerKey: string): void {
  addressOwners.set(address.toLowerCase(), ownerKey);
}
export function ownerForAddress(address: string): string | null {
  return addressOwners.get(address.trim().toLowerCase()) ?? null;
}
