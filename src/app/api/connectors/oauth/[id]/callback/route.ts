import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { resolveSession } from "@/lib/session";
import { OAUTH_PROVIDERS, oauthCreds } from "@/lib/connectors-oauth";
import { saveOAuthTokens } from "@/lib/connectors-vault";
import { cookieDomainForHost, oauthRedirectUri, verifyShopifyHmac } from "@/lib/oauth-helpers";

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
    const domain = cookieDomainForHost(request.headers.get("host"));
    for (const name of [`au-oauth-state-${id}`, `au-oauth-shop-${id}`, `au-oauth-pkce-${id}`]) {
      res.cookies.set(name, "", {
        httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0,
        ...(domain ? { domain } : {}),
      });
    }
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
  const redirectUri = oauthRedirectUri(request.url, id);
  // Shopify signs callbacks: verify HMAC over sorted params (minus hmac)
  // with the app secret, timing-safe, and shop must match the cookie.
  if (id === "shopify") {
    // Raw k=v join per Shopify docs; URLSearchParams.toString() would
    // percent-encode values and break valid callbacks.
    const ok = verifyShopifyHmac(request.nextUrl.searchParams, creds.clientSecret);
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

  // Meta/Instagram/Threads short-lived tokens die in ~1h: exchange for
  // long-lived (~60d) before storing. Failure keeps the short token —
  // the grant still worked, it just needs reconnecting sooner.
  let accessToken = data.access_token as string;
  let expiresIn = data.expires_in;
  const longLivedUrl =
    id === "instagram"
      ? `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(creds.clientSecret)}&access_token=${encodeURIComponent(accessToken)}`
      : id === "threads" || id === "threads-messages"
        ? `https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=${encodeURIComponent(creds.clientSecret)}&access_token=${encodeURIComponent(accessToken)}`
        : provider.env === "META"
          ? `https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(creds.clientId)}&client_secret=${encodeURIComponent(creds.clientSecret)}&fb_exchange_token=${encodeURIComponent(accessToken)}`
          : null;
  if (longLivedUrl) {
    try {
      const res = await fetch(longLivedUrl, { cache: "no-store" });
      const exchanged = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok && typeof exchanged.access_token === "string") {
        accessToken = exchanged.access_token;
        if (exchanged.expires_in != null) expiresIn = exchanged.expires_in;
      }
    } catch {
      // Keep short-lived token; reconnect is the honest fallback.
    }
  }

  // Non-secret grant context tools need later: Shopify shop host,
  // Atlassian cloudId (first accessible site; label shows which).
  const meta: Record<string, string> = {};
  if (id === "shopify" && shop) meta.shop = shop;
  let atlassianLabel: string | undefined;
  if (id === "atlassian") {
    try {
      const res = await fetch(
        "https://api.atlassian.com/oauth/token/accessible-resources",
        { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" },
      );
      if (res.ok) {
        const sites = (await res.json().catch(() => [])) as Array<{ id?: string; name?: string; url?: string }>;
        const first = Array.isArray(sites) ? sites[0] : undefined;
        if (first?.id) {
          meta.cloudId = first.id;
          if (first.url) meta.siteUrl = first.url;
          atlassianLabel = first.name;
        }
      }
    } catch {
      // cloudId can be re-read later via atlassian.resources.
    }
  }

  let label = atlassianLabel ?? provider.userinfoLabel?.(data);
  if (!label && provider.userinfoUrl) {
    try {
      const res = await fetch(provider.userinfoUrl, {
        method: provider.userinfoMethod ?? "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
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
    accessToken,
    refreshToken:
      typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    // Some providers send expires_in as a numeric string.
    expiresAt:
      expiresIn != null &&
      expiresIn !== "" &&
      Number.isFinite(Number(expiresIn))
      ? Date.now() + Number(expiresIn) * 1000
      : undefined,
    scope: typeof data.scope === "string" ? data.scope : undefined,
    label,
    ...(Object.keys(meta).length ? { meta } : {}),
  }, session.ownerKey);

  return back(`connected=${encodeURIComponent(id)}`);
}
