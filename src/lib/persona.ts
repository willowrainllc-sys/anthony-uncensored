import "server-only";
import { cookies } from "next/headers";

export function personaConfigured() {
  return Boolean(process.env.PERSONA_API_KEY && process.env.PERSONA_TEMPLATE_ID);
}
export async function ageVerified() {
  return (await cookies()).get("au-age-verified")?.value === "1";
}
export async function setAgeVerified() {
  (await cookies()).set("au-age-verified", "1", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
export async function createPersonaInquiry(email?: string) {
  const res = await fetch("https://withpersona.com/api/v1/inquiries", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PERSONA_API_KEY}`,
      "Content-Type": "application/json",
      "Persona-Version": "2023-01-05",
    },
    body: JSON.stringify({ data: { attributes: { "inquiry-template-id": process.env.PERSONA_TEMPLATE_ID, "reference-id": email || undefined } } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.detail || "Persona inquiry failed.");
  const id = data?.data?.id as string;
  return { id, url: `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(id)}` };
}
export async function personaInquiryApproved(id: string) {
  const res = await fetch(`https://withpersona.com/api/v1/inquiries/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.PERSONA_API_KEY}`, "Persona-Version": "2023-01-05" },
  });
  if (!res.ok) return false;
  const data = await res.json().catch(() => ({}));
  const status = data?.data?.attributes?.status;
  return status === "approved" || status === "completed";
}
