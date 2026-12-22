import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db-url";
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

  // Without a Postgres-backed Better Auth store, route email/password through
  // Supabase Auth (already configured for Google) so users can still sign in.
  if (shouldUseSupabaseEmailFallback()) {
    if (path === "/sign-in/email") {
      const body = await readJson(request);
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

    if (path === "/sign-up/email") {
      const body = await readJson(request);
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
  }

  return withReadableErrors(authPost, request).catch((error) => {
    console.error("[auth:POST]", error);
    return Response.json(
      { message: "Authentication service error.", code: "AUTH_SERVER_ERROR" },
      { status: 500, headers: NO_STORE },
    );
  });
}
