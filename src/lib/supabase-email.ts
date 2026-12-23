import "server-only";
import { envValue } from "./env";
import { isDatabaseConfigured } from "./db-url";
import {
  getSupabaseAnonKey,
  getSupabaseAuthUrl,
  isSupabaseAuthConfigured,
  normalizeUser,
  readTokens,
  setSessionCookies,
  type SupabaseTokens,
  type SupabaseUser,
} from "./supabase-auth";

/**
 * When the Postgres-backed Better Auth store is unavailable but Supabase Auth is
 * configured (as on the current production deployment), email/password
 * sign-in and sign-up fall back to Supabase so users can still get in. Sessions
 * created this way use the same HttpOnly cookies as the Google flow and are
 * resolved by `resolveSession` with no database needed.
 */
export function shouldUseSupabaseEmailFallback() {
  return !isDatabaseConfigured() && isSupabaseAuthConfigured();
}

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(status: number, message: string, code: string) {
  return Response.json({ message, code }, { status, headers: NO_STORE });
}

function userPayload(user: SupabaseUser) {
  const createdAt = user.createdAt ?? new Date().toISOString();
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerified: true,
    image: null,
    createdAt,
    updatedAt: createdAt,
  };
}

async function readErrorMessage(response: Response, fallback: string) {
  const data = (await response.json().catch(() => null)) as
    | {
        message?: string;
        msg?: string;
        error_description?: string;
        error?: string;
      }
    | null;
  return (
    data?.message || data?.msg || data?.error_description || data?.error || fallback
  );
}

function friendlyError(message: string, status: number) {
  if (/invalid login credentials|invalid_grant/i.test(message)) {
    return "Invalid email or password.";
  }
  if (/email.*not confirmed|not confirmed/i.test(message)) {
    return "Your email hasn't been confirmed yet. Please try signing in again.";
  }
  if (/already registered|already exists|user_already_exists|email_exists/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (/email address.*(invalid|not valid)|invalid.*email/i.test(message)) {
    return "That email address was rejected. Try a different email.";
  }
  if (/rate limit|too many/i.test(message) || status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return message;
}

async function postAuth(path: string, body: Record<string, unknown>) {
  const url = getSupabaseAuthUrl();
  const key = getSupabaseAnonKey();
  return fetch(`${url}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}

/** Service-role key, trimmed. Empty string when not configured on this deploy. */
function getSupabaseServiceKey() {
  return envValue("SUPABASE_SERVICE_ROLE_KEY");
}

function adminHeaders(serviceKey: string) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
}

async function sessionResponse(tokens: SupabaseTokens, user: SupabaseUser) {
  await setSessionCookies(tokens);
  return Response.json(
    { redirect: false, token: tokens.access_token, user: userPayload(user) },
    { headers: NO_STORE },
  );
}

interface PasswordGrant {
  tokens?: SupabaseTokens;
  user?: SupabaseUser;
  status?: number;
  message?: string;
}

async function passwordGrant(email: string, password: string): Promise<PasswordGrant> {
  let response: Response;
  try {
    response = await postAuth("token?grant_type=password", { email, password });
  } catch (error) {
    return { message: (error as Error).message, status: 0 };
  }
  const data = (await response.json().catch(() => null)) as
    | Record<string, unknown>
    | null;
  if (response.ok && data) {
    const tokens = readTokens(data);
    const user = normalizeUser(data.user);
    if (tokens && user) return { tokens, user };
  }
  return {
    status: response.status,
    message: data
      ? String(
          data.error_description ?? data.msg ?? data.message ?? data.error ?? "",
        )
      : "",
  };
}

/** Creates an already-confirmed user with the service role (bypasses email). */
async function adminCreateConfirmedUser(
  serviceKey: string,
  {
    name,
    email,
    password,
  }: { name: string; email: string; password: string },
): Promise<{ user?: SupabaseUser; status?: number; errorCode?: string; message?: string }> {
  const url = getSupabaseAuthUrl();
  try {
    const response = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: adminHeaders(serviceKey),
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name },
      }),
      cache: "no-store",
    });
    const data = (await response.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (response.ok) {
      const user = normalizeUser(data);
      return { user: user ?? undefined, status: response.status };
    }
    return {
      status: response.status,
      errorCode: data
        ? String(data.error_code ?? data.code ?? "")
        : "",
      message: data
        ? String(data.msg ?? data.message ?? data.error_description ?? data.error ?? "")
        : "",
    };
  } catch (error) {
    return { status: 0, message: (error as Error).message };
  }
}

async function adminConfirmUser(serviceKey: string, userId: string) {
  const url = getSupabaseAuthUrl();
  try {
    const response = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
      method: "PUT",
      headers: adminHeaders(serviceKey),
      body: JSON.stringify({ email_confirm: true }),
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Finds an existing Supabase user id by email via the admin API. */
async function adminFindUserId(serviceKey: string, email: string) {
  const url = getSupabaseAuthUrl();
  const target = email.trim().toLowerCase();
  try {
    for (let page = 1; page <= 10; page += 1) {
      const response = await fetch(
        `${url}/auth/v1/admin/users?page=${page}&per_page=200`,
        { headers: adminHeaders(serviceKey), cache: "no-store" },
      );
      if (!response.ok) return null;
      const data = (await response.json().catch(() => null)) as
        | { users?: unknown[] }
        | null;
      const users = Array.isArray(data?.users) ? data.users : [];
      for (const entry of users) {
        const record = entry as { id?: unknown; email?: unknown };
        if (
          typeof record.email === "string" &&
          record.email.toLowerCase() === target &&
          typeof record.id === "string"
        ) {
          return record.id;
        }
      }
      if (users.length < 200) break;
    }
    return null;
  } catch {
    return null;
  }
}

/** Best-effort confirmation email resend when auto-confirm isn't possible. */
async function tryResendConfirmation(email: string) {
  try {
    await postAuth("resend", { type: "signup", email });
  } catch {
    /* email delivery may not be configured; ignore */
  }
}

/**
 * Prefers creating the account with the service role so it is confirmed
 * immediately and the user is signed in without an email round-trip. Falls back
 * to the public sign-up endpoint if the service key is missing or rejected.
 */
export async function supabaseEmailSignUp(
  name: string,
  email: string,
  password: string,
) {
  const serviceKey = getSupabaseServiceKey();

  if (serviceKey) {
    const created = await adminCreateConfirmedUser(serviceKey, {
      name,
      email,
      password,
    });

    if (created.user) {
      const grant = await passwordGrant(email, password);
      if (grant.tokens && grant.user) return sessionResponse(grant.tokens, grant.user);

      // Account exists but couldn't sign in yet (e.g. confirmation lag): confirm
      // explicitly and retry once.
      if (await adminConfirmUser(serviceKey, created.user.id)) {
        const retry = await passwordGrant(email, password);
        if (retry.tokens && retry.user) return sessionResponse(retry.tokens, retry.user);
      }

      return Response.json(
        {
          redirect: false,
          token: null,
          user: userPayload(created.user),
          requiresEmailConfirmation: true,
          message:
            "Your account was created. Sign in with the email and password you just chose.",
        },
        { headers: NO_STORE },
      );
    }

    const alreadyExists =
      created.status === 422 || /exists/i.test(created.errorCode ?? "");
    if (alreadyExists) {
      const userId = await adminFindUserId(serviceKey, email);
      if (userId) await adminConfirmUser(serviceKey, userId);
      const grant = await passwordGrant(email, password);
      if (grant.tokens && grant.user) return sessionResponse(grant.tokens, grant.user);
      return errorResponse(
        409,
        "An account with this email already exists. Sign in instead.",
        "USER_ALREADY_EXISTS",
      );
    }
    // Any other admin failure (bad/absent service key, etc.) falls through to the
    // public sign-up path below.
  }

  // Public sign-up fallback (no usable service key).
  let response: Response;
  try {
    response = await postAuth("signup", {
      email,
      password,
      data: { full_name: name },
    });
  } catch (error) {
    console.error("[supabase-email] sign-up request failed:", (error as Error).message);
    return errorResponse(
      503,
      "Could not reach the sign-up service. Try again shortly.",
      "SERVICE_UNAVAILABLE",
    );
  }

  const data = (await response.json().catch(() => null)) as
    | Record<string, unknown>
    | null;
  if (!response.ok) {
    const raw = data
      ? String(data.message ?? data.msg ?? data.error_description ?? data.error ?? "")
      : "";
    const message = friendlyError(raw || "Could not create the account.", response.status);
    return errorResponse(
      response.status === 422 ? 422 : response.status || 400,
      message,
      /already|exists/i.test(raw) ? "USER_ALREADY_EXISTS" : "SIGN_UP_FAILED",
    );
  }

  const user = normalizeUser(data?.user ?? null);
  const tokens = data ? readTokens(data) : null;

  if (tokens && user) {
    return sessionResponse(tokens, user);
  }

  // The account was created (HTTP 200) but Supabase requires email confirmation
  // and no session was issued. Surface a clear, actionable message instead of a
  // confusing bad-gateway error, and best-effort resend the confirmation email.
  await tryResendConfirmation(email);
  return Response.json(
    {
      redirect: false,
      token: null,
      user: user ? userPayload(user) : null,
      requiresEmailConfirmation: true,
      message:
        "Account created. Your deployment requires email confirmation before the first sign-in — check your inbox for the confirmation link.",
    },
    { headers: NO_STORE },
  );
}

export async function supabaseEmailSignIn(email: string, password: string) {
  let response: Response;
  try {
    response = await postAuth("token?grant_type=password", { email, password });
  } catch (error) {
    console.error("[supabase-email] sign-in request failed:", (error as Error).message);
    return errorResponse(
      503,
      "Could not reach the sign-in service. Try again shortly.",
      "SERVICE_UNAVAILABLE",
    );
  }

  if (!response.ok) {
    const raw = await readErrorMessage(response, "Could not sign in.");

    // Auto-confirm pre-existing unconfirmed accounts (e.g. created before
    // auto-confirm was enabled) so they can sign in immediately, then retry.
    const serviceKey = getSupabaseServiceKey();
    if (/email.*not confirmed|not confirmed/i.test(raw) && serviceKey) {
      const userId = await adminFindUserId(serviceKey, email);
      if (userId && (await adminConfirmUser(serviceKey, userId))) {
        const retry = await postAuth("token?grant_type=password", {
          email,
          password,
        });
        if (retry.ok) {
          const retryData = (await retry.json().catch(() => null)) as
            | Record<string, unknown>
            | null;
          const tokens = retryData ? readTokens(retryData) : null;
          const user = normalizeUser(retryData?.user ?? null);
          if (tokens && user) return sessionResponse(tokens, user);
        }
      }
    }

    const message = friendlyError(raw, response.status);
    return errorResponse(
      /invalid login credentials|invalid_grant/i.test(raw) ? 401 : response.status,
      message,
      "INVALID_EMAIL_OR_PASSWORD",
    );
  }

  const data = (await response.json().catch(() => null)) as
    | Record<string, unknown>
    | null;
  if (!data) {
    return errorResponse(502, "Unexpected response from the sign-in service.", "BAD_GATEWAY");
  }
  const tokens = readTokens(data);
  const user = normalizeUser(data.user);
  if (!tokens || !user) {
    return errorResponse(502, "Unexpected response from the sign-in service.", "BAD_GATEWAY");
  }

  return sessionResponse(tokens, user);
}
