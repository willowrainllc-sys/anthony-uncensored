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
  // Accept "mystore", "mystore.myshopify.com", or a pasted URL host.
  // Previously the suffix was stripped character-by-character, turning
  // "mystore.myshopify.com" into the nonexistent shop "mystoremyshopifycom".
  const shop = (request.nextUrl.searchParams.get("shop") || "")
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/\.myshopify\.com$/, "");
  if (
    provider.authorizeUrl.includes("{shop}") &&
    !/^[a-z0-9][a-z0-9-]*$/.test(shop)
  ) {
    return NextResponse.redirect(
      new URL(`/connectors?error=${encodeURIComponent(id)}-shop`, request.url),
    );
  }
  const state = crypto.randomBytes(24).toString("base64url");
  // Canonical apex origin: starting on www. used to send a www.
  // redirect_uri that never matches the apex registration in provider
  // apps, so every grant failed. Prefer NEXT_PUBLIC_SITE_URL, else
  // strip a leading www. from the request host.
  const canonical = (() => {
    const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (env) { try { return new URL(env).origin; } catch { /* fall through */ } }
    const u = new URL(request.url);
    if (u.hostname.startsWith("www.")) u.hostname = u.hostname.slice(4);
    return u.origin;
  })();
  const redirectUri = `${canonical}/api/connectors/oauth/${id}/callback`;
  const authorize = new URL(provider.authorizeUrl.replace("{shop}", shop));
  authorize.searchParams.set("client_id", creds.clientId);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  if (provider.scopes.length) {
    // Shopify and Slack expect comma-separated scopes; OAuth2 default is space.
    const separator = id === "shopify" || id === "slack" ? "," : " ";
    authorize.searchParams.set("scope", provider.scopes.join(separator));
  }
  authorize.searchParams.set("state", state);
  for (const [k, v] of Object.entries(provider.authorizeParams ?? {})) {
    authorize.searchParams.set(k, v);
  }
  // PKCE S256 (mandatory for Canva): verifier in httpOnly cookie,
  // challenge on the authorize URL, verifier sent at token exchange.
  let codeVerifier = "";
  if (provider.pkce) {
    codeVerifier = crypto.randomBytes(32).toString("base64url");
    authorize.searchParams.set(
      "code_challenge",
      crypto.createHash("sha256").update(codeVerifier).digest("base64url"),
    );
    authorize.searchParams.set("code_challenge_method", "S256");
  }
  const res = NextResponse.redirect(authorize.toString());
  if (codeVerifier) {
    res.cookies.set(`au-oauth-pkce-${id}`, codeVerifier, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 10,
    });
  }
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
