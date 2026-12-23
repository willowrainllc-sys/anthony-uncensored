import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { personaConfigured, ageVerified, setAgeVerified, createPersonaInquiry, personaInquiryApproved } from "@/lib/persona";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const email = session.user.email || undefined;
  const inquiryId = request.nextUrl.searchParams.get("inquiryId");
  if (inquiryId && personaConfigured() && await personaInquiryApproved(inquiryId, email)) await setAgeVerified(email, inquiryId);
  return Response.json({ configured: personaConfigured(), verified: await ageVerified(email) });
}
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!personaConfigured()) return Response.json({ error: "Age verification setup needed: Persona account/template not configured yet. No one is marked verified until Persona approves.", configured: false }, { status: 503 });
  try {
    const inquiry = await createPersonaInquiry(session.user.email || undefined);
    return Response.json({ configured: true, ...inquiry });
  } catch (e) { return Response.json({ error: (e as Error).message }, { status: 502 }); }
}
