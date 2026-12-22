import { NextRequest, NextResponse } from "next/server";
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
  const back = (query: string) =>
    NextResponse.redirect(new URL(`/connectors?${query}`, request.url));
  const session = await resolveSession(request.headers);
  if (!session) return back(`error=${encodeURIComponent(id)}-signin`);
  const provider = OAUTH_PROVIDERS[id];
  const creds = oauthCreds(id);
  if (!provider || !creds) return back(`error=${encodeURIComponent(id)}-setup`);

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(`au-oauth-state-${id}`)?.value;
  if (!code || !state || !expected || state !== expected) {
    return back(`error=${encodeURIComponent(id)}-state`);
  }
  const shop = request.cookies.get(`au-oauth-shop-${id}`)?.value || "";
  const redirectUri = new URL(
    `/api/connectors/oauth/${id}/callback`,
    request.url,
  ).toString();

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
  });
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
    expiresAt:
      typeof data.expires_in === "number"
        ? Date.now() + data.expires_in * 1000
        : undefined,
    scope: typeof data.scope === "string" ? data.scope : undefined,
    label,
  });

  const res = back(`connected=${encodeURIComponent(id)}`);
  res.cookies.delete(`au-oauth-state-${id}`);
  res.cookies.delete(`au-oauth-shop-${id}`);
  return res;
}
