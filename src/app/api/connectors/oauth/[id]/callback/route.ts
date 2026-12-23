import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { resolveSession } from "@/lib/session";
import { OAUTH_PROVIDERS, oauthCreds } from "@/lib/connectors-oauth";
import { saveOAuthTokens } from "@/lib/connectors-vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Provider callback after the user grants access on the provider's
 * permissions screen. Exchanges the code, stores tokens encrypted in
 * the connector vault, and returns to the dashboard showing Connected.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // Clear the one-time state/shop cookies on EVERY exit, not just success,
  // so a failed attempt cannot be replayed or leak into the next attempt.
  const back = (query: string) => {
    const res = NextResponse.redirect(
      new URL(`/connectors?${query}`, request.url),
    );
    res.cookies.delete(`au-oauth-state-${id}`);
    res.cookies.delete(`au-oauth-shop-${id}`);
    res.cookies.delete(`au-oauth-pkce-${id}`);
    return res;
  };
  const session = await resolveSession(request.headers);
  if (!session) return back(`error=${encodeURIComponent(id)}-signin`);
  const provider = OAUTH_PROVIDERS[id];
  const creds = oauthCreds(id);
  if (!provider || !creds) return back(`error=${encodeURIComponent(id)}-setup`);

  // Provider-side denial/error (e.g. ?error=access_denied) is not a state
  // failure; report it distinctly instead of misleading "-state".
  if (request.nextUrl.searchParams.get("error")) {
    return back(`error=${encodeURIComponent(id)}-denied`);
  }
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(`au-oauth-state-${id}`)?.value;
  const stateOk =
    Boolean(state && expected) &&
    state!.length === expected!.length &&
    crypto.timingSafeEqual(Buffer.from(state!), Buffer.from(expected!));
  if (!code || !stateOk) {
    return back(`error=${encodeURIComponent(id)}-state`);
  }
  const shop = request.cookies.get(`au-oauth-shop-${id}`)?.value || "";
  // A {shop} token URL with a missing/tampered shop cookie would POST the
  // client secret to a malformed or attacker-chosen myshopify host.
  if (
    provider.tokenUrl.includes("{shop}") &&
    !/^[a-z0-9][a-z0-9-]*$/.test(shop)
  ) {
    return back(`error=${encodeURIComponent(id)}-shop`);
  }
  const canonical = (() => {
    const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (env) { try { return new URL(env).origin; } catch { /* fall through */ } }
    const u = new URL(request.url);
    if (u.hostname.startsWith("www.")) u.hostname = u.hostname.slice(4);
    return u.origin;
  })();
  const redirectUri = `${canonical}/api/connectors/oauth/${id}/callback`;
  // Shopify signs callbacks: verify HMAC over sorted params (minus hmac)
  // with the app secret, timing-safe, and shop must match the cookie.
  if (id === "shopify") {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    const hmac = params.get("hmac") || "";
    params.delete("hmac");
    params.sort();
    const digest = crypto.createHmac("sha256", creds.clientSecret)
      .update(params.toString()).digest("hex");
    const ok = hmac.length === digest.length &&
      crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(digest));
    const shopParam = (request.nextUrl.searchParams.get("shop") || "").toLowerCase();
    if (!ok || shopParam !== `${shop}.myshopify.com`) {
      return back(`error=${encodeURIComponent(id)}-hmac`);
    }
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
  });
  const codeVerifier = request.cookies.get(`au-oauth-pkce-${id}`)?.value;
  if (provider.pkce) {
    if (!codeVerifier) return back(`error=${encodeURIComponent(id)}-state`);
    body.set("code_verifier", codeVerifier);
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  if (provider.tokenAuth === "basic") {
    headers.Authorization = `Basic ${Buffer.from(
      `${creds.clientId}:${creds.clientSecret}`,
    ).toString("base64")}`;
  } else {
    body.set("client_id", creds.clientId);
    body.set("client_secret", creds.clientSecret);
  }

  let data: Record<string, unknown>;
  try {
    const res = await fetch(provider.tokenUrl.replace("{shop}", shop), {
      method: "POST",
      headers,
      body,
      cache: "no-store",
    });
    data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.access_token !== "string") {
      return back(`error=${encodeURIComponent(id)}-token`);
    }
  } catch {
    return back(`error=${encodeURIComponent(id)}-token`);
  }

  let label = provider.userinfoLabel?.(data);
  if (!label && provider.userinfoUrl) {
    try {
      const res = await fetch(provider.userinfoUrl, {
        headers: { Authorization: `Bearer ${data.access_token as string}` },
        cache: "no-store",
      });
      if (res.ok) {
        label = provider.userinfoLabel?.(
          (await res.json()) as Record<string, unknown>,
        );
      }
    } catch {
      // Label is cosmetic; the grant itself already succeeded.
    }
  }

  await saveOAuthTokens(id, {
    accessToken: data.access_token as string,
    refreshToken:
      typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    // Some providers send expires_in as a numeric string.
    expiresAt:
      data.expires_in != null &&
      data.expires_in !== "" &&
      Number.isFinite(Number(data.expires_in))
      ? Date.now() + Number(data.expires_in) * 1000
      : undefined,
    scope: typeof data.scope === "string" ? data.scope : undefined,
    label,
  });

  return back(`connected=${encodeURIComponent(id)}`);
}
