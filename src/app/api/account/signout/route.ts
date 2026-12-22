import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { clearSessionCookies } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  await auth.api
    .signOut({ headers: request.headers })
    .catch(() => undefined);
  await clearSessionCookies();

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return Response.redirect(new URL("/auth/sign-in", request.url), 303);
  }
  return Response.json({ ok: true });
}
