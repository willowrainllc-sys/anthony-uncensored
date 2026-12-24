import "server-only";
import crypto from "crypto";
import { cookies, headers } from "next/headers";
import {
  cookieDomainForHost, vaultEntriesForOwner, vaultEntryVisibleToOwner,
  vaultOwnerStamp,
} from "./oauth-helpers";
import { OAUTH_PROVIDERS, oauthCreds } from "./connectors-oauth";

/**
 * Connector credential vault.
 * Keys are AES-256-GCM encrypted server-side and stored only in an
 * httpOnly cookie (never localStorage, never returned to the client).
 * Encryption key derives from CONNECTORS_ENCRYPTION_KEY or BETTER_AUTH_SECRET.
 * This is per-browser storage until a durable DB table is available;
 * the UI labels it as such. No plaintext ever leaves the server.
 */
const COOKIE = "au-connectors-vault"; // legacy single-cookie vault (read-only migration)
const ENTRY_PREFIX = "au-conn-"; // per-connector cookies: au-conn-<id> (7201327)
const entryCookie = (id: string) => `${ENTRY_PREFIX}${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

function key() {
  const secret =
    process.env.CONNECTORS_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "";
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest();
}

export interface VaultEntry {
  enc: string;
  verified: boolean;
  at: string;
  /** "api-key" (default) or "oauth" — enc holds the token JSON for oauth */
  kind?: "api-key" | "oauth";
  /** account/workspace label shown in the dashboard, never a secret */
  label?: string;
}
export type Vault = Record<string, VaultEntry>;

/**
 * Read the vault: one cookie per connector entry (au-conn-<id>, the
 * 7201327 split — a single vault cookie silently overflowed the ~4KB
 * browser limit and grants did not persist), each entry stamped with a
 * hash of its owner's key. When ownerKey is supplied (every HTTP entry
 * point must supply it), entries bound to a different signed-in user
 * are hidden: signing out and in as someone else on the same browser
 * must not hand over the previous user's connector tokens. Legacy
 * unbound entries (pre-binding split cookies, and the pre-split single
 * cookie) are accepted once and re-stamped on the next write; a legacy
 * single cookie bound to another owner (v2 payload) is hidden likewise.
 * Per-entry cookies win over the legacy cookie.
 */
interface EntryCookie { id?: string; ownerStamp?: string; entry?: VaultEntry }

function parseEntryCookie(value: string): EntryCookie | null {
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as EntryCookie;
  } catch {
    return null; // corrupt entry: skip it, the rest still load
  }
}

/** Legacy single-cookie payload, decrypted; null when absent/unreadable. */
function parseLegacyVault(raw: string | undefined, k: Buffer): unknown {
  if (!raw) return null;
  try {
    const [ivB, tagB, dataB] = raw.split(".");
    const decipher = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(ivB, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plain) as unknown;
  } catch {
    return null; // legacy unreadable: per-entry cookies still load
  }
}

export async function readVault(ownerKey?: string): Promise<Vault> {
  const k = key();
  if (!k) return {};
  const store = await cookies();
  const vault: Vault = {};
  const legacy = vaultEntriesForOwner(parseLegacyVault(store.get(COOKIE)?.value, k), ownerKey);
  if (legacy) Object.assign(vault, legacy as Vault);
  for (const c of store.getAll()) {
    if (!c.name.startsWith(ENTRY_PREFIX)) continue;
    const parsed = parseEntryCookie(c.value);
    if (!parsed?.id || !parsed.entry?.enc) continue;
    if (!vaultEntryVisibleToOwner(parsed.ownerStamp, ownerKey)) continue;
    vault[parsed.id] = parsed.entry;
  }
  return vault;
}

function encryptValue(value: string) {
  const k = key();
  if (!k) throw new Error("Server encryption secret is not configured.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".");
}

export function decryptValue(enc: string): string | null {
  const k = key();
  if (!k) return null;
  try {
    const [ivB, tagB, dataB] = enc.split(".");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      k,
      Buffer.from(ivB, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagB, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

export async function writeVault(vault: Vault, ownerKey?: string) {
  const k = key();
  if (!k) throw new Error("Server encryption secret is not configured.");
  const store = await cookies();
  // Domain-scoped so www and apex share the vault (OAuth callbacks land
  // on the canonical apex even when Connect started on www).
  const domain = cookieDomainForHost((await headers()).get("host"));
  const opts = {
    httpOnly: true, secure: true, sameSite: "lax" as const, path: "/",
    maxAge: 60 * 60 * 24 * 365,
    ...(domain ? { domain } : {}),
  };
  const expire = (name: string) => {
    if (domain) store.set(name, "", { ...opts, maxAge: 0 });
    else store.delete(name);
  };
  // Existing entry stamps: a trusted caller writing without an ownerKey
  // must not strip the binding off entries it rewrites, and one user's
  // write must not delete another user's entries (the split lets both
  // vaults coexist; only a same-connector save overwrites, as the
  // cookie name is per-connector).
  const existing = new Map<string, EntryCookie>();
  for (const c of store.getAll()) {
    if (!c.name.startsWith(ENTRY_PREFIX)) continue;
    const parsed = parseEntryCookie(c.value);
    if (parsed) existing.set(c.name, parsed);
  }
  const stamp = ownerKey ? vaultOwnerStamp(ownerKey) : undefined;
  const keep = new Set<string>();
  for (const [id, entry] of Object.entries(vault)) {
    const name = entryCookie(id);
    keep.add(name);
    const ownerStamp = stamp ?? existing.get(name)?.ownerStamp;
    const value = Buffer.from(
      JSON.stringify({ id, ...(ownerStamp ? { ownerStamp } : {}), entry }),
      "utf8",
    ).toString("base64url");
    store.set(name, value, opts);
  }
  for (const [name, parsed] of existing) {
    if (keep.has(name)) continue;
    // Delete only this owner's (or legacy unbound) stale entries.
    if (vaultEntryVisibleToOwner(parsed.ownerStamp, ownerKey)) expire(name);
  }
  // Migration complete once entries are split; drop the legacy cookie
  // unless it is bound to a different owner (their entries are not ours
  // to delete, and readVault already hides it from this owner).
  const legacyRaw = store.get(COOKIE)?.value;
  if (legacyRaw) {
    const legacy = parseLegacyVault(legacyRaw, k) as
      | { v?: number; owner?: string }
      | null;
    const boundToOther =
      legacy?.v === 2 && legacy.owner && ownerKey && legacy.owner !== ownerKey;
    if (!boundToOther) expire(COOKIE);
  }
}

export async function saveConnectorKey(id: string, apiKey: string, verified: boolean, ownerKey?: string) {
  const vault = await readVault(ownerKey);
  vault[id] = { enc: encryptValue(apiKey), verified, at: new Date().toISOString(), kind: "api-key" };
  await writeVault(vault, ownerKey);
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  label?: string;
  /** non-secret grant context: shopify shop host, atlassian cloudId */
  meta?: Record<string, string>;
}

export async function saveOAuthTokens(id: string, tokens: OAuthTokens, ownerKey?: string) {
  const vault = await readVault(ownerKey);
  vault[id] = {
    enc: encryptValue(JSON.stringify(tokens)),
    verified: true,
    at: new Date().toISOString(),
    kind: "oauth",
    label: tokens.label,
  };
  await writeVault(vault, ownerKey);
}

export async function getOAuthTokens(id: string, ownerKey?: string): Promise<OAuthTokens | null> {
  const vault = await readVault(ownerKey);
  const entry = vault[id];
  if (!entry || entry.kind !== "oauth") return null;
  const plain = decryptValue(entry.enc);
  if (!plain) return null;
  try { return JSON.parse(plain) as OAuthTokens; } catch { return null; }
}

export async function getConnectorCredential(
  id: string,
  ownerKey?: string,
): Promise<{ token: string; kind: "api-key" | "oauth"; meta?: Record<string, string> } | null> {
  const vault = await readVault(ownerKey);
  const entry = vault[id];
  if (!entry) return null;
  if (entry.kind !== "oauth") {
    const token = decryptValue(entry.enc);
    return token ? { token, kind: "api-key" } : null;
  }
  const tokens = await getOAuthTokens(id, ownerKey);
  if (!tokens?.accessToken) return null;
  // Refresh: grants used to 401 after ~1h while the UI said Connected
  // because expiresAt/refreshToken were stored but never read.
  const expired = tokens.expiresAt != null && tokens.expiresAt < Date.now() + 60_000;
  if (!expired) return { token: tokens.accessToken, kind: "oauth", meta: tokens.meta };
  if (!tokens.refreshToken) return null; // needs reconnect, not a dead token
  const provider = OAUTH_PROVIDERS[id];
  const creds = oauthCreds(id);
  if (!provider || !creds) return null;
  // Per-store token URLs (Shopify) cannot refresh without the shop host;
  // offline tokens there do not expire, so reconnect is the honest path.
  if (provider.tokenUrl.includes("{shop}")) return null;
  try {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    };
    if (provider.tokenAuth === "basic") {
      headers.Authorization = `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`;
    } else {
      body.set("client_id", creds.clientId);
      body.set("client_secret", creds.clientSecret);
    }
    const res = await fetch(provider.tokenUrl, {
      method: "POST", headers, body, cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.access_token !== "string") return null;
    const rotated: OAuthTokens = {
      accessToken: data.access_token,
      refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : tokens.refreshToken,
      expiresAt: data.expires_in != null && Number.isFinite(Number(data.expires_in))
        ? Date.now() + Number(data.expires_in) * 1000 : undefined,
      scope: typeof data.scope === "string" ? data.scope : tokens.scope,
      label: tokens.label,
      meta: tokens.meta,
    };
    await saveOAuthTokens(id, rotated, ownerKey).catch(() => {});
    return { token: rotated.accessToken, kind: "oauth", meta: rotated.meta };
  } catch {
    return null;
  }
}

export async function getConnectorKey(id: string, ownerKey?: string): Promise<string | null> {
  return (await getConnectorCredential(id, ownerKey))?.token ?? null;
}

export async function removeConnector(id: string, ownerKey?: string) {
  const vault = await readVault(ownerKey);
  delete vault[id];
  await writeVault(vault, ownerKey);
}

/** Env-configured connectors (deployment-level, already wired). */
export const ENV_CONNECTORS: Record<string, string[]> = {
  supabase: ["SUPABASE_ACCESS_TOKEN"], // anon key cannot run the management tool
  stripe: ["STRIPE_SECRET_KEY"],
  "hugging-face": ["HUGGINGFACE_API_KEY", "HF_TOKEN"],
  ideavo: ["IDEAVO_API_KEY"],
  svix: ["SVIX_API_KEY"],
  resend: ["RESEND_API_KEY"],
  vercel: ["VERCEL_TOKEN"],
  github: ["GITHUB_TOKEN"],
};

export function envConnected(id: string) {
  const names = ENV_CONNECTORS[id];
  if (!names) return false;
  return names.some((n) => Boolean(process.env[n]?.trim()));
}

/** Live test calls for core connectors. Returns verified true/false + note. */
export async function testConnector(
  id: string,
  apiKey: string,
): Promise<{ verified: boolean; note: string }> {
  const bearer = { Authorization: `Bearer ${apiKey}` };
  const tests: Record<string, { url: string; headers?: Record<string, string> }> = {
    "hugging-face": { url: "https://huggingface.co/api/whoami-v2", headers: bearer },
    github: { url: "https://api.github.com/user", headers: { ...bearer, Accept: "application/vnd.github+json" } },
    vercel: { url: "https://api.vercel.com/v2/user", headers: bearer },
    supabase: { url: "https://api.supabase.com/v1/projects", headers: bearer },
    stripe: { url: "https://api.stripe.com/v1/balance", headers: bearer },
    resend: { url: "https://api.resend.com/domains", headers: bearer },
    openrouter: { url: "https://openrouter.ai/api/v1/auth/key", headers: bearer },
    groq: { url: "https://api.groq.com/openai/v1/models", headers: bearer },
    deepseek: { url: "https://api.deepseek.com/models", headers: bearer },
    cloudflare: { url: "https://api.cloudflare.com/client/v4/user/tokens/verify", headers: bearer },
    netlify: { url: "https://api.netlify.com/api/v1/user", headers: bearer },
    neon: { url: "https://console.neon.tech/api/v2/projects", headers: bearer },
    elevenlabs: { url: "https://api.elevenlabs.io/v1/user", headers: { "xi-api-key": apiKey } },
    deepgram: { url: "https://api.deepgram.com/v1/projects", headers: { Authorization: `Token ${apiKey}` } },
    square: { url: "https://connect.squareup.com/v2/locations", headers: bearer },
    notion: { url: "https://api.notion.com/v1/users/me", headers: { ...bearer, "Notion-Version": "2022-06-28" } },
    slack: { url: "https://slack.com/api/auth.test", headers: bearer },
    linear: { url: "https://api.linear.app/graphql", headers: { Authorization: apiKey.startsWith("lin_api_") ? apiKey : `Bearer ${apiKey}`, "Content-Type": "application/json" } },
    todoist: { url: "https://api.todoist.com/rest/v2/projects", headers: bearer },
    typeform: { url: "https://api.typeform.com/me", headers: bearer },
    calendly: { url: "https://api.calendly.com/users/me", headers: bearer },
    gumroad: { url: "https://api.gumroad.com/v2/user", headers: bearer },
    figma: { url: "https://api.figma.com/v1/me", headers: { "X-Figma-Token": apiKey } },
    dropbox: { url: "https://api.dropboxapi.com/2/users/get_current_account", headers: bearer },
    hubspot: { url: "https://api.hubapi.com/crm/v3/objects/contacts?limit=1", headers: bearer },
    canva: { url: "https://api.canva.com/rest/v1/users/me", headers: bearer },
  };
  // Wix paste format is accountId:apiKey; Shopify paste is shop:token.
  if (id === "wix" || id === "shopify" || id === "plaid") {
    try {
      if (id === "plaid") {
        const clientId = process.env.PLAID_CLIENT_ID?.trim();
        const secret = process.env.PLAID_SECRET?.trim();
        const env = (process.env.PLAID_ENV?.trim() || "sandbox").toLowerCase();
        if (!clientId || !secret) {
          return { verified: false, note: "Saved encrypted. Plaid is needs-setup: seat PLAID_CLIENT_ID/PLAID_SECRET/PLAID_ENV before balances can verify." };
        }
        const res = await fetch(`https://${env}.plaid.com/accounts/get`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: clientId, secret, access_token: apiKey }),
          cache: "no-store",
        });
        return res.ok
          ? { verified: true, note: "Connection verified." }
          : { verified: false, note: `Plaid returned ${res.status}. Check the access token and PLAID_ENV.` };
      }
      const [head, ...rest] = apiKey.split(":");
      const secretPart = rest.join(":");
      if (!head || !secretPart) {
        return { verified: false, note: id === "wix"
          ? "Saved encrypted. Paste Wix as accountId:apiKey so sites can be listed."
          : "Saved encrypted. Paste Shopify as shop:access-token, or Connect with your shop name." };
      }
      const res = id === "wix"
        ? await fetch("https://www.wixapis.com/site-list/v2/sites/query", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: secretPart, "wix-account-id": head.trim() },
            body: JSON.stringify({ query: { paging: { limit: 1 } } }), cache: "no-store",
          })
        : await fetch(`https://${head.toLowerCase().replace(/\.myshopify\.com$/, "")}.myshopify.com/admin/api/2025-01/shop.json`, {
            headers: { "X-Shopify-Access-Token": secretPart }, cache: "no-store",
          });
      return res.ok
        ? { verified: true, note: "Connection verified." }
        : { verified: false, note: `Provider returned ${res.status}. Check the key.` };
    } catch {
      return { verified: false, note: "Could not reach provider to test." };
    }
  }
  const test = tests[id];
  if (!test) return { verified: false, note: "Saved encrypted. Live test not wired for this connector yet." };
  try {
    const res = id === "linear"
      ? await fetch(test.url, { method: "POST", headers: test.headers, body: JSON.stringify({ query: "{ viewer { id name } }" }), cache: "no-store" })
      : id === "dropbox"
        ? await fetch(test.url, { method: "POST", headers: test.headers, cache: "no-store" })
        : await fetch(test.url, { headers: test.headers, cache: "no-store" });
    return res.ok
      ? { verified: true, note: "Connection verified." }
      : { verified: false, note: `Provider returned ${res.status}. Check the key.` };
  } catch {
    return { verified: false, note: "Could not reach provider to test." };
  }
}
