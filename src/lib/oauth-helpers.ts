import crypto from "crypto";

/**
 * Pure helpers for the connector OAuth/vault layer.
 * No `server-only`, no `next/headers` — unit-testable with plain Node.
 * Nothing here logs or returns secret values.
 */

/** Canonical origin for OAuth redirect URIs.
 *  NEXT_PUBLIC_SITE_URL / CONNECTORS_CANONICAL_ORIGIN wins when seated;
 *  otherwise the request origin with a leading `www.` stripped, so a flow
 *  started on www sends the apex redirect URI that providers have
 *  registered. Start and callback MUST both use this — the token exchange
 *  redirect_uri has to match the authorize one byte for byte. */
export function canonicalOrigin(
  requestUrl: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.NEXT_PUBLIC_SITE_URL?.trim() || env.CONNECTORS_CANONICAL_ORIGIN?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Misconfigured env must not break connect; fall through to request.
    }
  }
  const url = new URL(requestUrl);
  url.hostname = url.hostname.replace(/^www\./, "");
  return url.origin;
}

export function oauthRedirectUri(
  requestUrl: string,
  connectorId: string,
  env: Record<string, string | undefined> = process.env,
): string {
  return `${canonicalOrigin(requestUrl, env)}/api/connectors/oauth/${connectorId}/callback`;
}

/** Cookie Domain attribute so state/shop/PKCE/vault cookies set on www are
 *  visible on the apex callback (and vice versa). Returns undefined for
 *  localhost, IPs, and shared suffixes (vercel.app) where a Domain
 *  attribute would be rejected or unsafe. */
export function cookieDomainForHost(host: string | null | undefined): string | undefined {
  if (!host) return undefined;
  const hostname = host.split(":")[0].toLowerCase().replace(/^www\./, "");
  if (!hostname.includes(".")) return undefined;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return undefined;
  if (hostname === "vercel.app" || hostname.endsWith(".vercel.app")) return undefined;
  // Only scope to the registrable-looking apex we derived by stripping www;
  // deeper subdomains keep host-only cookies (safer default).
  const labels = hostname.split(".");
  if (labels.length !== 2) return undefined;
  return `.${hostname}`;
}

/** PKCE S256 challenge for a verifier (RFC 7636). */
export function pkceChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export function newPkceVerifier(): string {
  return crypto.randomBytes(48).toString("base64url");
}

/** Shopify callback HMAC verification (docs: sort params excluding `hmac`
 *  and `signature`, join `key=value` with `&`, HMAC-SHA256 hex with the
 *  app secret). Constant-time compare. */
export function verifyShopifyHmac(
  params: URLSearchParams,
  clientSecret: string,
): boolean {
  const provided = params.get("hmac");
  if (!provided || !clientSecret) return false;
  const pairs: string[] = [];
  for (const key of [...new Set([...params.keys()])].sort()) {
    if (key === "hmac" || key === "signature") continue;
    for (const value of params.getAll(key)) pairs.push(`${key}=${value}`);
  }
  const digest = crypto
    .createHmac("sha256", clientSecret)
    .update(pairs.join("&"))
    .digest("hex");
  const a = Buffer.from(digest);
  const b = Buffer.from(provided.toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Vault payload owner check. v2 payloads are {v:2, owner, entries};
 *  legacy payloads are the bare entries record (pre-binding cookies).
 *  - ownerKey supplied + v2 + mismatch  -> null (another user's vault)
 *  - ownerKey supplied + legacy         -> entries (migrates on next write)
 *  - no ownerKey (trusted server caller)-> entries
 *  Returns the entries record or null. */
export function vaultEntriesForOwner(
  parsed: unknown,
  ownerKey: string | undefined,
): Record<string, unknown> | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (record.v === 2 && record.entries && typeof record.entries === "object") {
    if (ownerKey && record.owner !== ownerKey) return null;
    return record.entries as Record<string, unknown>;
  }
  return record;
}

export function vaultPayload(entries: Record<string, unknown>, ownerKey?: string) {
  return ownerKey ? { v: 2, owner: ownerKey, entries } : entries;
}

/** Per-entry vault cookie owner stamp (7201327 split: one au-conn-<id>
 *  cookie per connector). The stamp is a hash of the ownerKey, never the
 *  ownerKey itself, so the next user on this browser cannot read the
 *  previous user's identifier out of the cookie. */
export function vaultOwnerStamp(ownerKey: string): string {
  return crypto
    .createHash("sha256")
    .update(`vault-entry-owner:${ownerKey}`)
    .digest("base64url");
}

/** Is a per-entry vault cookie visible to this owner?
 *  - no ownerKey (trusted server caller) -> visible
 *  - legacy unbound entry (no stamp)     -> visible (re-stamped on write)
 *  - stamp matches this owner            -> visible
 *  - stamp for another owner             -> hidden */
export function vaultEntryVisibleToOwner(
  stamp: string | undefined,
  ownerKey: string | undefined,
): boolean {
  if (!ownerKey || !stamp) return true;
  return stamp === vaultOwnerStamp(ownerKey);
}
