import { NextRequest } from "next/server";
import { verifyPersonaWebhook, PERSONA_MARKER } from "@/lib/persona";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Persona webhook: signature-verified, idempotent ack. Entitlement is
// granted on the signed-in return flow (/api/age-verify?inquiryId=)
// after server-side re-fetch, because a webhook cannot set the user's
// cookie and there is no durable age-verified DB column yet.
const seen = new Set<string>();
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifyPersonaWebhook(raw, request.headers.get("persona-signature"))) {
    return Response.json({ error: "Invalid Persona signature." }, { status: 401 });
  }
  let event: any = {};
  try { event = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const name = event?.data?.attributes?.name || "unknown";
  const eventId = event?.data?.id || `${name}:${event?.data?.attributes?.payload?.data?.id || ""}`;
  const duplicate = seen.has(eventId);
  if (!duplicate) { seen.add(eventId); if (seen.size > 5000) seen.clear(); }
  return Response.json({ ok: true, marker: PERSONA_MARKER, event: name, duplicate,
    entitlement: "granted on signed-in return flow after approved re-fetch" });
}
