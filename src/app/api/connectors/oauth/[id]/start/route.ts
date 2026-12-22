import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { resolveSession } from "@/lib/session";
import { OAUTH_PROVIDERS, oauthCreds } from "@/lib/connectors-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Start of the connect flow: redirect to the provider's own login /
 * account chooser / workspace select / permissions screen.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await resolveSession(request.headers);
  if (!session) {
    return NextResponse.redirect(new URL("/auth/sign-in", request.url));
  }
  const provider = OAUTH_PROVIDERS[id];
  const creds = oauthCreds(id);
  if (!provider || !creds) {
    return NextResponse.redirect(
      new URL(`/connectors?error=${encodeURIComponent(id)}-setup`, request.url),
    );
  }
  const shop = (request.nextUrl.searchParams.get("shop") || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (provider.authorizeUrl.includes("{shop}") && !shop) {
    return NextResponse.redirect(
      new URL(`/connectors?error=${encodeURIComponent(id)}-shop`, request.url),
    );
  }
  const state = crypto.randomBytes(24).toString("base64url");
  const redirectUri = new URL(
    `/api/connectors/oauth/${id}/callback`,
    request.url,
  ).toString();
  const authorize = new URL(provider.authorizeUrl.replace("{shop}", shop));
  authorize.searchParams.set("client_id", creds.clientId);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  if (provider.scopes.length) {
    authorize.searchParams.set("scope", provider.scopes.join(" "));
  }
  authorize.searchParams.set("state", state);
  for (const [k, v] of Object.entries(provider.authorizeParams ?? {})) {
    authorize.searchParams.set(k, v);
  }
  const res = NextResponse.redirect(authorize.toString());
  res.cookies.set(`au-oauth-state-${id}`, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });
  if (shop) {
    res.cookies.set(`au-oauth-shop-${id}`, shop, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10,
    });
  }
  return res;
}
