import { NextRequest } from "next/server";
import {
  buildGoogleAuthorizeUrl,
  createPkcePair,
  isSupabaseAuthConfigured,
  setPkceCookies,
} from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const nextParam = request.nextUrl.searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") ? nextParam : "/";

  if (!isSupabaseAuthConfigured()) {
    return Response.redirect(`${origin}/auth/sign-in?error=supabase`, 303);
  }

  const { verifier, challenge } = createPkcePair();
  await setPkceCookies(verifier, next);
  return Response.redirect(buildGoogleAuthorizeUrl({ origin, challenge }), 303);
}
