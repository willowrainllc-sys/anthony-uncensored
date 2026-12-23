import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";
import { OAUTH_PROVIDERS, oauthCreds } from "./connectors-oauth";

/**
 * Connector credential vault.
 * Keys are AES-256-GCM encrypted server-side and stored only in an
 * httpOnly cookie (never localStorage, never returned to the client).
 * Encryption key derives from CONNECTORS_ENCRYPTION_KEY or BETTER_AUTH_SECRET.
 * This is per-browser storage until a durable DB table is available;
 * the UI labels it as such. No plaintext ever leaves the server.
 */
const COOKIE = "au-connectors-vault";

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

export async function readVault(): Promise<Vault> {
  const k = key();
  if (!k) return {};
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return {};
  try {
    const [ivB, tagB, dataB] = raw.split(".");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      k,
      Buffer.from(ivB, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagB, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plain) as Vault;
  } catch {
    return {};
  }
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

export async function writeVault(vault: Vault) {
  const k = key();
  if (!k) throw new Error("Server encryption secret is not configured.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(vault), "utf8"),
    cipher.final(),
  ]);
  const value = [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".");
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function saveConnectorKey(id: string, apiKey: string, verified: boolean) {
  const vault = await readVault();
  vault[id] = { enc: encryptValue(apiKey), verified, at: new Date().toISOString(), kind: "api-key" };
  await writeVault(vault);
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  label?: string;
}

export async function saveOAuthTokens(id: string, tokens: OAuthTokens) {
  const vault = await readVault();
  vault[id] = {
    enc: encryptValue(JSON.stringify(tokens)),
    verified: true,
    at: new Date().toISOString(),
    kind: "oauth",
    label: tokens.label,
  };
  await writeVault(vault);
}

export async function getOAuthTokens(id: string): Promise<OAuthTokens | null> {
  const vault = await readVault();
  const entry = vault[id];
  if (!entry || entry.kind !== "oauth") return null;
  const plain = decryptValue(entry.enc);
  if (!plain) return null;
  try { return JSON.parse(plain) as OAuthTokens; } catch { return null; }
}

export async function getConnectorCredential(
  id: string,
): Promise<{ token: string; kind: "api-key" | "oauth" } | null> {
  const vault = await readVault();
  const entry = vault[id];
  if (!entry) return null;
  if (entry.kind !== "oauth") {
    const token = decryptValue(entry.enc);
    return token ? { token, kind: "api-key" } : null;
  }
  const tokens = await getOAuthTokens(id);
  if (!tokens?.accessToken) return null;
  // Refresh: grants used to 401 after ~1h while the UI said Connected
  // because expiresAt/refreshToken were stored but never read.
  const expired = tokens.expiresAt != null && tokens.expiresAt < Date.now() + 60_000;
  if (!expired) return { token: tokens.accessToken, kind: "oauth" };
  if (!tokens.refreshToken) return null; // needs reconnect, not a dead token
  const provider = OAUTH_PROVIDERS[id];
  const creds = oauthCreds(id);
  if (!provider || !creds) return null;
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
    };
    await saveOAuthTokens(id, rotated).catch(() => {});
    return { token: rotated.accessToken, kind: "oauth" };
  } catch {
    return null;
  }
}

export async function getConnectorKey(id: string): Promise<string | null> {
  return (await getConnectorCredential(id))?.token ?? null;
}

export async function removeConnector(id: string) {
  const vault = await readVault();
  delete vault[id];
  await writeVault(vault);
}

/** Env-configured connectors (deployment-level, already wired). */
export const ENV_CONNECTORS: Record<string, string[]> = {
  supabase: ["SUPABASE_URL", "SUPABASE_ANON_KEY"],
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
    linear: { url: "https://api.linear.app/graphql", headers: { Authorization: apiKey, "Content-Type": "application/json" } },
    todoist: { url: "https://api.todoist.com/rest/v2/projects", headers: bearer },
    typeform: { url: "https://api.typeform.com/me", headers: bearer },
    calendly: { url: "https://api.calendly.com/users/me", headers: bearer },
    gumroad: { url: "https://api.gumroad.com/v2/user", headers: bearer },
    figma: { url: "https://api.figma.com/v1/me", headers: { "X-Figma-Token": apiKey } },
    dropbox: { url: "https://api.dropboxapi.com/2/users/get_current_account", headers: bearer },
    hubspot: { url: "https://api.hubapi.com/crm/v3/objects/contacts?limit=1", headers: bearer },
  };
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
