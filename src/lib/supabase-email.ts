import "server-only";
import { isDatabaseConfigured } from "./db-url";
import {
  getSupabaseAnonKey,
  getSupabaseAuthUrl,
  isSupabaseAuthConfigured,
  normalizeUser,
  readTokens,
  setSessionCookies,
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
  return Response.json(
    { message, code },
    { status, headers: NO_STORE },
  );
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
  return data?.message || data?.msg || data?.error_description || data?.error || fallback;
}

function friendlyError(message: string, status: number) {
  if (/invalid login credentials|invalid_grant/i.test(message)) {
    return "Invalid email or password.";
  }
  if (/already registered|already exists|user_already_exists/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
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
    const message = friendlyError(raw, response.status);
    return errorResponse(
      /invalid login credentials|invalid_grant/i.test(raw) ? 401 : response.status,
      message,
      "INVALID_EMAIL_OR_PASSWORD",
    );
  }

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) {
    return errorResponse(502, "Unexpected response from the sign-in service.", "BAD_GATEWAY");
  }
  const tokens = readTokens(data);
  const user = normalizeUser(data.user);
  if (!tokens || !user) {
    return errorResponse(502, "Unexpected response from the sign-in service.", "BAD_GATEWAY");
  }

  await setSessionCookies(tokens);
  return Response.json(
    { redirect: false, token: tokens.access_token, user: userPayload(user) },
    { headers: NO_STORE },
  );
}

export async function supabaseEmailSignUp(
  name: string,
  email: string,
  password: string,
) {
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

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    const raw = data
      ? String(data.message ?? data.msg ?? data.error_description ?? data.error ?? "")
      : "";
    const message = friendlyError(raw || "Could not create the account.", response.status);
    return errorResponse(
      response.status === 422 ? 422 : response.status || 400,
      message,
      /already/i.test(raw) ? "USER_ALREADY_EXISTS" : "SIGN_UP_FAILED",
    );
  }

  const user = normalizeUser(data?.user ?? null);
  const tokens = data ? readTokens(data) : null;

  if (tokens && user) {
    await setSessionCookies(tokens);
    return Response.json(
      { redirect: false, token: tokens.access_token, user: userPayload(user) },
      { headers: NO_STORE },
    );
  }

  if (!user) {
    return errorResponse(502, "Unexpected response from the sign-up service.", "BAD_GATEWAY");
  }

  return Response.json(
    {
      redirect: false,
      token: null,
      user: userPayload(user),
      requiresEmailConfirmation: true,
      message:
        "Account created. Check your email for the confirmation link, then sign in.",
    },
    { headers: NO_STORE },
  );
}
