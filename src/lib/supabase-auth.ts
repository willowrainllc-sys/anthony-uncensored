import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { envValue } from "./env";

const ACCESS_COOKIE = "au-sb-access";
const REFRESH_COOKIE = "au-sb-refresh";
const EXPIRES_COOKIE = "au-sb-expires";
const PKCE_COOKIE = "au-sb-pkce";
const NEXT_COOKIE = "au-sb-next";

const ACCESS_MAX_AGE = 60 * 60 * 24 * 7;
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;

export function getSupabaseAuthUrl() {
  return (envValue("SUPABASE_URL") || envValue("NEXT_PUBLIC_SUPABASE_URL"))
    .replace(/\/+$/, "");
}

export function getSupabaseAnonKey() {
  return envValue("SUPABASE_ANON_KEY") || envValue("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export function isSupabaseAuthConfigured() {
  return Boolean(getSupabaseAuthUrl() && getSupabaseAnonKey());
}

function cookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(maxAge ? { maxAge } : {}),
  };
}

export interface SupabaseTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface SupabaseUser {
  id: string;
  email: string;
  name: string;
  /** ISO timestamp from Supabase `created_at`; drives the free-trial window. */
  createdAt?: string;
  /** True only when Supabase confirmed the email (link click or OAuth).
   *  Required for admin — see admin-allowlist isAdminSession. */
  emailVerified: boolean;
  provider?: string;
}

export interface SupabaseSession {
  user: SupabaseUser;
  accessToken: string;
}

export function normalizeUser(raw: unknown): SupabaseUser | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : "";
  if (!id) return null;
  const email = typeof record.email === "string" ? record.email : "";
  const metadata =
    typeof record.user_metadata === "object" && record.user_metadata !== null
      ? (record.user_metadata as Record<string, unknown>)
      : {};
  const name =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    email.split("@")[0] ||
    "Friend";
  const createdAt =
    typeof record.created_at === "string" && record.created_at
      ? record.created_at
      : undefined;
  const emailVerified = Boolean(
    (typeof record.email_confirmed_at === "string" && record.email_confirmed_at) ||
      (typeof record.confirmed_at === "string" && record.confirmed_at),
  );
  const appMetadata =
    typeof record.app_metadata === "object" && record.app_metadata !== null
      ? (record.app_metadata as Record<string, unknown>)
      : {};
  const provider =
    typeof appMetadata.provider === "string" ? appMetadata.provider : undefined;
  return { id, email, name, createdAt, emailVerified, provider };
}

export function createPkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");
  return { verifier, challenge };
}

export function buildGoogleAuthorizeUrl({
  origin,
  challenge,
}: {
  origin: string;
  challenge: string;
}) {
  const url = getSupabaseAuthUrl();
  const params = new URLSearchParams({
    provider: "google",
    redirect_to: `${origin}/account/callback`,
    code_challenge: challenge,
    code_challenge_method: "s256",
    flow_type: "pkce",
  });
  return `${url}/auth/v1/authorize?${params.toString()}`;
}

export async function setPkceCookies(verifier: string, next: string) {
  const store = await cookies();
  store.set(PKCE_COOKIE, verifier, cookieOptions(60 * 10));
  store.set(NEXT_COOKIE, next, cookieOptions(60 * 10));
}

export async function readPkce() {
  const store = await cookies();
  return {
    verifier: store.get(PKCE_COOKIE)?.value ?? "",
    next: store.get(NEXT_COOKIE)?.value ?? "/",
  };
}

export async function clearPkceCookies() {
  const store = await cookies();
  store.delete(PKCE_COOKIE);
  store.delete(NEXT_COOKIE);
}

export async function exchangeCodeForSession(
  code: string,
  verifier: string,
): Promise<{ tokens: SupabaseTokens; user: SupabaseUser } | null> {
  const url = getSupabaseAuthUrl();
  const key = getSupabaseAnonKey();
  if (!url || !key) return null;

  try {
    const response = await fetch(
      `${url}/auth/v1/token?grant_type=pkce`,
      {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
        cache: "no-store",
      },
    );

    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    const tokens = readTokens(data);
    const user = normalizeUser(data.user);
    if (!tokens || !user) return null;
    return { tokens, user };
  } catch (error) {
    console.warn("[supabase] code exchange failed:", (error as Error).message);
    return null;
  }
}

export function readTokens(data: Record<string, unknown>): SupabaseTokens | null {
  const access = data.access_token;
  const refresh = data.refresh_token;
  const expires = data.expires_in;
  if (typeof access !== "string" || !access) return null;
  if (typeof refresh !== "string" || !refresh) return null;
  return {
    access_token: access,
    refresh_token: refresh,
    expires_in: typeof expires === "number" ? expires : 3600,
  };
}

async function refreshSession(
  refreshToken: string,
): Promise<{ tokens: SupabaseTokens; user: SupabaseUser } | null> {
  const url = getSupabaseAuthUrl();
  const key = getSupabaseAnonKey();
  if (!url || !key) return null;

  try {
    const response = await fetch(
      `${url}/auth/v1/token?grant_type=refresh_token`,
      {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    const tokens = readTokens(data);
    const user = normalizeUser(data.user);
    if (!tokens || !user) return null;
    return { tokens, user };
  } catch (error) {
    console.warn("[supabase] token refresh failed:", (error as Error).message);
    return null;
  }
}

async function fetchUser(accessToken: string): Promise<SupabaseUser | null> {
  const url = getSupabaseAuthUrl();
  const key = getSupabaseAnonKey();
  if (!url || !key) return null;

  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!response.ok) return null;
    return normalizeUser(await response.json());
  } catch (error) {
    console.warn("[supabase] user lookup failed:", (error as Error).message);
    return null;
  }
}

export async function setSessionCookies(tokens: SupabaseTokens) {
  const store = await cookies();
  const accessAge = Math.min(Math.max(tokens.expires_in, 60), ACCESS_MAX_AGE);
  store.set(ACCESS_COOKIE, tokens.access_token, cookieOptions(accessAge));
  store.set(
    REFRESH_COOKIE,
    tokens.refresh_token,
    cookieOptions(REFRESH_MAX_AGE),
  );
  store.set(
    EXPIRES_COOKIE,
    String(Date.now() + tokens.expires_in * 1000),
    cookieOptions(REFRESH_MAX_AGE),
  );
}

export async function clearSessionCookies() {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  store.delete(EXPIRES_COOKIE);
}

/**
 * Reads the Supabase session from HttpOnly cookies. When the access token has
 * expired it is refreshed transparently; the refreshed tokens are persisted
 * whenever cookies are writable (route handlers), and used in-memory otherwise.
 */
export async function getSupabaseSession(): Promise<SupabaseSession | null> {
  if (!isSupabaseAuthConfigured()) return null;
  const store = await cookies();
  const access = store.get(ACCESS_COOKIE)?.value ?? "";
  const refresh = store.get(REFRESH_COOKIE)?.value ?? "";
  const expiresAt = Number(store.get(EXPIRES_COOKIE)?.value ?? "0");

  if (access && expiresAt > Date.now() + 60_000) {
    const user = await fetchUser(access);
    if (user) return { user, accessToken: access };
  }

  if (!refresh) return null;
  const refreshed = await refreshSession(refresh);
  if (!refreshed) return null;

  try {
    await setSessionCookies(refreshed.tokens);
  } catch {
    /* cookies are read-only in server components; keep the in-memory session */
  }

  return { user: refreshed.user, accessToken: refreshed.tokens.access_token };
}
