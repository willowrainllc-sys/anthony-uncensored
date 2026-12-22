import { NextRequest } from "next/server";
import { getRequestOrigin, safeNextPath } from "@/lib/site";
import {
  clearPkceCookies,
  exchangeCodeForSession,
  readPkce,
  setSessionCookies,
} from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const errorDescription =
    params.get("error_description") ?? params.get("error");

  if (errorDescription) {
    return Response.redirect(
      `${origin}/auth/sign-in?error=${encodeURIComponent(errorDescription)}`,
      303,
    );
  }
  if (!code) {
    return Response.redirect(`${origin}/auth/sign-in?error=missing_code`, 303);
  }

  const { verifier, next: rawNext } = await readPkce();
  const next = safeNextPath(rawNext);
  if (!verifier) {
    return Response.redirect(`${origin}/auth/sign-in?error=expired`, 303);
  }

  const result = await exchangeCodeForSession(code, verifier);
  if (!result) {
    return Response.redirect(`${origin}/auth/sign-in?error=exchange_failed`, 303);
  }

  await setSessionCookies(result.tokens);
  await clearPkceCookies();

  return Response.redirect(`${origin}${next}`, 303);
}
