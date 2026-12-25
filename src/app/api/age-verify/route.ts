import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { personaConfigured, personaStatus, ageVerified, setAgeVerified, createPersonaInquiry, personaInquiryApproved } from "@/lib/persona";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session?.user.email) return Response.json({ error: "Sign in first.", ...personaStatus() }, { status: 401 });
  const email = session.user.email;
  const inquiryId = request.nextUrl.searchParams.get("inquiryId");
  if (inquiryId && personaConfigured() && await personaInquiryApproved(inquiryId, email)) await setAgeVerified(email, inquiryId);
  return Response.json({ ...personaStatus(), verified: await ageVerified(email) });
}
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session?.user.email) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!personaConfigured()) return Response.json({ error: "Age verification is not available on this deployment yet. No one is marked verified until Persona approves an inquiry.", ...personaStatus() }, { status: 503 });
  try {
    const inquiry = await createPersonaInquiry(session.user.email);
    return Response.json({ ...personaStatus(), ...inquiry });
  } catch (e) { return Response.json({ error: (e as Error).message }, { status: 502 }); }
}
