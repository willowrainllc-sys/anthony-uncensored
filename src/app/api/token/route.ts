import { NextRequest } from "next/server";
import { signJWT } from "@vercel/kms";
import { resolveSession } from "@/lib/session";
import { isAdminEmail } from "@/lib/admin-allowlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Vercel KMS issuer "anthony uncensored" (ES512). The private key never
// leaves Vercel; this project already has a project grant for all
// environments. Override with VERCEL_KMS_ISSUER_ID if the issuer rotates.
const ISSUER_ID =
  process.env.VERCEL_KMS_ISSUER_ID ?? "1047d9fc-1ac1-4fcc-8b67-fafb1f0cda0e";

// Shared admin allowlist: Anthony's Gmails on file + ADMIN_EMAILS env
// (Selena/Lily once their addresses are confirmed — never invented).
const isAdmin = isAdminEmail;

/**
 * Mints a short-lived (5 minute) KMS-signed JWT for the signed-in user.
 * Authenticated only: an unauthenticated caller must never receive a token,
 * and role is derived from the session, never from the request.
 * Verify anywhere against https://kms.vercel.com/<issuerId>/jwks.json
 */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in to get a token." }, { status: 401 });
  }

  try {
    const { token, keyId, algorithm } = await signJWT({
      issuerId: ISSUER_ID,
      claims: {
        sub: session.user.id,
        accountId: session.user.id,
        email: session.user.email,
        role: isAdmin(session.user.email) ? "admin" : "user",
      },
      ttl: 300,
    });
    return Response.json(
      { token, keyId, algorithm, expiresIn: 300 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { error: "Could not sign a token right now. Try again." },
      { status: 502 },
    );
  }
}
