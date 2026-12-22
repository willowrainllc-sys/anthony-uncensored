import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deployment health probe. Reports *whether* required environment variables are
 * present (never their values) and whether the Postgres pool can run a trivial
 * query. This makes a production auth failure self-diagnosing: if
 * `database.reachable` is false or `env.DATABASE_URL` is missing, sign-up and
 * sign-in will fail with a 503 on this deployment.
 *
 * It is intentionally unauthenticated but returns no secrets, only booleans and
 * a coarse error class, and only when a valid health token is supplied if one
 * is configured (HEALTH_TOKEN), so it can stay private in production.
 */
function hostOf(value: string | undefined) {
  if (!value) return null;
  try {
    return new URL(value).host;
  } catch {
    return "invalid-url";
  }
}

export async function GET(request: NextRequest) {
  const gate = process.env.HEALTH_TOKEN?.trim();
  if (gate) {
    const provided =
      request.nextUrl.searchParams.get("token") ??
      request.headers.get("x-health-token") ??
      "";
    if (provided !== gate) {
      return Response.json({ error: "Not found." }, { status: 404 });
    }
  }

  const env = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL?.trim()),
    BETTER_AUTH_SECRET: Boolean(process.env.BETTER_AUTH_SECRET?.trim()),
    BETTER_AUTH_URL: Boolean(process.env.BETTER_AUTH_URL?.trim()),
    NEXT_PUBLIC_SITE_URL: Boolean(process.env.NEXT_PUBLIC_SITE_URL?.trim()),
    IDEAVO_API_KEY: Boolean(process.env.IDEAVO_API_KEY?.trim()),
    IDEAVO_BASE_URL: Boolean(process.env.IDEAVO_BASE_URL?.trim()),
    IDEAVO_MODEL: Boolean(process.env.IDEAVO_MODEL?.trim()),
    SUPABASE_URL: Boolean(process.env.SUPABASE_URL?.trim()),
    SUPABASE_ANON_KEY: Boolean(process.env.SUPABASE_ANON_KEY?.trim()),
    STRIPE_SECRET_KEY: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    STRIPE_WEBHOOK_SECRET: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: Boolean(
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim(),
    ),
    SVIX_API_KEY: Boolean(process.env.SVIX_API_KEY?.trim()),
    SVIX_APP_ID: Boolean(process.env.SVIX_APP_ID?.trim()),
    SVIX_BASE_URL: Boolean(process.env.SVIX_BASE_URL?.trim()),
    HUGGINGFACE_API_KEY: Boolean(process.env.HUGGINGFACE_API_KEY?.trim()),
  };

  let database: {
    reachable: boolean;
    host: string | null;
    error?: string;
  } = {
    reachable: false,
    host: hostOf(process.env.DATABASE_URL),
  };

  if (env.DATABASE_URL) {
    try {
      // Imported lazily so a missing env var can't crash this route's import.
      const { Pool } = await import("pg");
      const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 8000,
      });
      try {
        await pool.query("select 1");
        database.reachable = true;
      } finally {
        await pool.end().catch(() => {});
      }
    } catch (error) {
      const message = (error as Error).message ?? "unknown error";
      database.error = /password authentication|role .* does not exist/i.test(
        message,
      )
        ? "auth_failed"
        : /ENOTFOUND|EAI_AGAIN/i.test(message)
          ? "dns_failed"
          : /ETIMEDOUT|timeout|terminating/i.test(message)
            ? "timeout"
            : /Connection terminated|ECONNREFUSED/i.test(message)
              ? "connection_refused"
              : "query_failed";
    }
  }

  const ok =
    database.reachable &&
    env.DATABASE_URL &&
    env.BETTER_AUTH_SECRET &&
    env.BETTER_AUTH_URL;

  return Response.json(
    {
      ok: Boolean(ok),
      checkedAt: new Date().toISOString(),
      env,
      database,
      note: ok
        ? "Environment and database look healthy."
        : "Auth endpoints will fail until the missing/unreachable items above are fixed in the deployment environment.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
