import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db-url";
import { isSupabaseAuthConfigured } from "@/lib/supabase-auth";
import {
  shouldUseSupabaseEmailFallback,
  supabaseEmailSignIn,
  supabaseEmailSignUp,
} from "@/lib/supabase-email";

const { GET: authGet, POST: authPost } = toNextJsHandler(auth);

const NO_STORE = { "Cache-Control": "no-store" };

function unavailableMessage() {
  return isDatabaseConfigured()
    ? "The account service could not reach its database. Please try again shortly."
    : "Email sign-in is not configured on this deployment yet. Use Continue with Google, or set DATABASE_URL (or POSTGRES_URL) in the deployment environment.";
}

/**
 * When something throws that is not a Better Auth `APIError` — most often the
 * database pool failing to connect — better-call logs `# SERVER_ERROR` and
 * returns an *empty* 500. The browser then shows a generic "Could not sign up."
 * with no clue what went wrong, so we turn that into a readable JSON error.
 */
async function withReadableErrors(
  handler: (request: Request) => Promise<Response>,
  request: Request,
): Promise<Response> {
  const response = await handler(request);
  if (response.status !== 500) return response;

  const body = await response.clone().text();
  if (body.trim()) return response;

  return Response.json(
    {
      message: unavailableMessage(),
      code: "SERVICE_UNAVAILABLE",
    },
    { status: 503, headers: NO_STORE },
  );
}

async function readJson(request: Request) {
  return (await request.json().catch(() => null)) as Record<string, unknown> | null;
}

export async function GET(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth/, "");
  if (!isDatabaseConfigured() && path === "/get-session") {
    return Response.json(null, { headers: NO_STORE });
  }

  return withReadableErrors(authGet, request).catch((error) => {
    console.error("[auth:GET]", error);
    return Response.json(
      { message: "Authentication service error.", code: "AUTH_SERVER_ERROR" },
      { status: 500, headers: NO_STORE },
    );
  });
}

export async function POST(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth/, "");

  const isEmailPath = path === "/sign-in/email" || path === "/sign-up/email";
  const supabaseReady = isSupabaseAuthConfigured();

  // Read the body once so it can still be handed to Better Auth, and so the
  // Supabase fallback can be tried if the database turns out to be down.
  let body: Record<string, unknown> | null = null;
  let upstreamRequest = request;
  if (isEmailPath && supabaseReady) {
    body = await readJson(request);
    upstreamRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: body ? JSON.stringify(body) : "",
    });
  }

  async function emailFallback() {
    if (path === "/sign-in/email") {
      const email = typeof body?.email === "string" ? body.email.trim() : "";
      const password = typeof body?.password === "string" ? body.password : "";
      if (!email || !password) {
        return Response.json(
          { message: "Enter your email and password.", code: "INVALID_INPUT" },
          { status: 400, headers: NO_STORE },
        );
      }
      return supabaseEmailSignIn(email, password);
    }

    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const name =
      typeof body?.name === "string" && body.name.trim()
        ? body.name.trim()
        : email.split("@")[0] || "Friend";
    if (!email || !password) {
      return Response.json(
        { message: "Enter your email and password.", code: "INVALID_INPUT" },
        { status: 400, headers: NO_STORE },
      );
    }
    if (password.length < 8) {
      return Response.json(
        { message: "Password must be at least 8 characters.", code: "PASSWORD_TOO_SHORT" },
        { status: 400, headers: NO_STORE },
      );
    }
    return supabaseEmailSignUp(name, email, password);
  }

  // No Postgres-backed Better Auth store: use Supabase Auth, which is already
  // configured for Google, so email/password users can still sign in.
  if (isEmailPath && body && shouldUseSupabaseEmailFallback()) {
    return emailFallback();
  }

  const response = await withReadableErrors(authPost, upstreamRequest).catch(
    (error) => {
      console.error("[auth:POST]", error);
      return Response.json(
        { message: "Authentication service error.", code: "AUTH_SERVER_ERROR" },
        { status: 500, headers: NO_STORE },
      );
    },
  );

  // Database reachable at check time but failing now: degrade to Supabase Auth
  // instead of leaving the user with a 500. Sign-in also falls back on rejected
  // credentials so accounts created in Supabase during an outage keep working
  // after the Postgres URL is repaired.
  const fallbackStatus =
    path === "/sign-in/email" ? response.status >= 400 : response.status >= 500;
  if (isEmailPath && body && fallbackStatus && supabaseReady) {
    return emailFallback();
  }

  return response;
}
