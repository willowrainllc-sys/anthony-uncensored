import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";
// PERSONA-BIGTHREE-1 (2026-12-25): Persona 18+ age gate, fail-closed.
// Env (Production, per Vercel project): PERSONA_API_KEY (sandbox or
// production key picks environment), PERSONA_TEMPLATE_ID (itmpl_...),
// PERSONA_WEBHOOK_SECRET (wbhsec_...), optional PERSONA_COOKIE_SECRET
// (falls back to BETTER_AUTH_SECRET). Values never returned/logged.
// Entitlement: signed httpOnly cookie bound to account email, set ONLY
// after server-side re-fetch shows inquiry status "approved" and the
// inquiry reference-id matches the signed-in email. Webhook verifies
// Persona-Signature but cannot set a user cookie; return-flow re-fetch
// is the entitlement grant. Unconfigured = nobody verified, chat/images
// stay open only because gate is inactive until keys are seated.
export const PERSONA_MARKER = "PERSONA-BIGTHREE-1";
const API = "https://api.withpersona.com/api/v1";
export function personaConfigured() {
  return Boolean(process.env.PERSONA_API_KEY?.trim() && process.env.PERSONA_TEMPLATE_ID?.trim());
}
export function personaEnvironment() {
  const k = process.env.PERSONA_API_KEY?.trim() || "";
  if (k.startsWith("persona_sandbox_")) return "sandbox";
  if (k.startsWith("persona_production_")) return "production";
  return k ? "unknown-key-format" : "not-seated";
}
export function personaStatus() {
  return { marker: PERSONA_MARKER, configured: personaConfigured(),
    environment: personaEnvironment(),
    webhookConfigured: Boolean(process.env.PERSONA_WEBHOOK_SECRET?.trim()),
    envNames: ["PERSONA_API_KEY", "PERSONA_TEMPLATE_ID", "PERSONA_WEBHOOK_SECRET"] };
}
function secret() { return process.env.PERSONA_COOKIE_SECRET || process.env.BETTER_AUTH_SECRET || ""; }
function sign(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
export async function ageVerified(email?: string) {
  if (!secret() || !email) return false;
  const raw = (await cookies()).get("au-age-verified")?.value || "";
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return false;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.exp || data.exp < Date.now()) return false;
    if (!data.sub || data.sub !== email.toLowerCase()) return false;
    return data.v === 1;
  } catch { return false; }
}
export async function setAgeVerified(email: string, inquiryId?: string) {
  if (!secret()) throw new Error("Age verification cookie secret not configured.");
  const payload = Buffer.from(JSON.stringify({ v: 1, sub: email.toLowerCase(), inq: inquiryId || null, exp: Date.now() + 365*24*60*60*1000 })).toString("base64url");
  (await cookies()).set("au-age-verified", `${payload}.${sign(payload)}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60*60*24*365 });
}
export async function createPersonaInquiry(email: string) {
  const res = await fetch(`${API}/inquiries`, { method: "POST",
    headers: { Authorization: `Bearer ${process.env.PERSONA_API_KEY}`, "Content-Type": "application/json", "Persona-Version": "2023-01-05" },
    body: JSON.stringify({ data: { attributes: { "inquiry-template-id": process.env.PERSONA_TEMPLATE_ID, "reference-id": email.toLowerCase() } } }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.detail || `Persona inquiry failed (HTTP ${res.status}).`);
  const id = data?.data?.id as string;
  if (!id) throw new Error("Persona inquiry failed: no inquiry id returned.");
  return { id, url: `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(id)}` };
}
export async function personaInquiryApproved(id: string, email: string) {
  const res = await fetch(`${API}/inquiries/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${process.env.PERSONA_API_KEY}`, "Persona-Version": "2023-01-05" } });
  if (!res.ok) return false;
  const data = await res.json().catch(() => ({}));
  const attrs = data?.data?.attributes || {};
  if (attrs.status !== "approved") return false;
  const ref = attrs["reference-id"];
  return Boolean(ref) && String(ref).toLowerCase() === email.toLowerCase();
}
// Persona-Signature: t=<unix>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>
// Rotation: space-separated sets, any match verifies. 300s replay window.
export function verifyPersonaWebhook(rawBody: string, header: string | null, nowSec = Math.floor(Date.now()/1000)) {
  const secretValue = process.env.PERSONA_WEBHOOK_SECRET?.trim() || "";
  if (!secretValue || !header) return false;
  for (const set of header.trim().split(/\s+/)) {
    const parts = Object.fromEntries(set.split(",").map(p => p.split("=", 2)));
    const t = Number(parts.t); const v1 = parts.v1 || "";
    if (!t || Math.abs(nowSec - t) > 300) continue;
    const expected = createHmac("sha256", secretValue).update(`${parts.t}.${rawBody}`).digest("hex");
    if (v1.length === expected.length && timingSafeEqual(Buffer.from(v1), Buffer.from(expected))) return true;
  }
  return false;
}
