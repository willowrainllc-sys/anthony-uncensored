import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

export function personaConfigured() {
  return Boolean(process.env.PERSONA_API_KEY && process.env.PERSONA_TEMPLATE_ID);
}
function secret() {
  return process.env.PERSONA_COOKIE_SECRET || process.env.BETTER_AUTH_SECRET || "";
}
function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export async function ageVerified(email?: string) {
  if (!secret()) return false;
  const raw = (await cookies()).get("au-age-verified")?.value || "";
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return false;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.exp || data.exp < Date.now()) return false;
    if (email && data.sub && data.sub !== email.toLowerCase()) return false;
    return data.v === 1;
  } catch { return false; }
}
export async function setAgeVerified(email?: string, inquiryId?: string) {
  if (!secret()) throw new Error("Age verification cookie secret not configured.");
  const payload = Buffer.from(JSON.stringify({ v: 1, sub: email?.toLowerCase() || null, inq: inquiryId || null, exp: Date.now() + 365*24*60*60*1000 })).toString("base64url");
  (await cookies()).set("au-age-verified", `${payload}.${sign(payload)}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60*60*24*365 });
}
export async function createPersonaInquiry(email?: string) {
  const res = await fetch("https://withpersona.com/api/v1/inquiries", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.PERSONA_API_KEY}`, "Content-Type": "application/json", "Persona-Version": "2023-01-05" },
    body: JSON.stringify({ data: { attributes: { "inquiry-template-id": process.env.PERSONA_TEMPLATE_ID, "reference-id": email?.toLowerCase() || undefined } } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.detail || "Persona inquiry failed.");
  const id = data?.data?.id as string;
  return { id, url: `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(id)}` };
}
export async function personaInquiryApproved(id: string, email?: string) {
  const res = await fetch(`https://withpersona.com/api/v1/inquiries/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.PERSONA_API_KEY}`, "Persona-Version": "2023-01-05" },
  });
  if (!res.ok) return false;
  const data = await res.json().catch(() => ({}));
  const attrs = data?.data?.attributes || {};
  if (attrs.status !== "approved") return false;
  const ref = attrs["reference-id"];
  if (email && ref && String(ref).toLowerCase() !== email.toLowerCase()) return false;
  return true;
}
