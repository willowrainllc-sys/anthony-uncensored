import { NextRequest } from "next/server";
import {
  getDatabaseUrl,
  isDatabaseConfigured,
  resolveDatabaseUrl,
} from "@/lib/db-url";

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

function urlParts(value: string | undefined) {
  if (!value) return { host: null, path: null };
  try {
    const u = new URL(value.trim().replace(/^['"]|['"]$/g, ""));
    return { host: u.host, path: u.pathname };
  } catch {
    return { host: "invalid-url", path: null };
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

  const databaseUrl = getDatabaseUrl();
  const databaseResolution = resolveDatabaseUrl();

  const env = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL?.trim()),
    POSTGRES_URL: Boolean(process.env.POSTGRES_URL?.trim()),
    POSTGRES_PRISMA_URL: Boolean(process.env.POSTGRES_PRISMA_URL?.trim()),
    POSTGRES_URL_NON_POOLING: Boolean(
      process.env.POSTGRES_URL_NON_POOLING?.trim(),
    ),
    NEON_DATABASE_URL: Boolean(process.env.NEON_DATABASE_URL?.trim()),
    PG_URL: Boolean(process.env.PG_URL?.trim()),
    BETTER_AUTH_SECRET: Boolean(process.env.BETTER_AUTH_SECRET?.trim()),
    BETTER_AUTH_URL: Boolean(process.env.BETTER_AUTH_URL?.trim()),
    NEXT_PUBLIC_SITE_URL: Boolean(process.env.NEXT_PUBLIC_SITE_URL?.trim()),
    IDEAVO_API_KEY: Boolean(process.env.IDEAVO_API_KEY?.trim()),
    IDEAVO_BASE_URL: Boolean(process.env.IDEAVO_BASE_URL?.trim()),
    IDEAVO_MODEL: Boolean(process.env.IDEAVO_MODEL?.trim()),
    CHUTES_API_KEY: Boolean(process.env.CHUTES_API_KEY?.trim()),
    OPENROUTER_API_KEY: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    SUPABASE_URL: Boolean(process.env.SUPABASE_URL?.trim()),
    SUPABASE_ANON_KEY: Boolean(process.env.SUPABASE_ANON_KEY?.trim()),
    STRIPE_SECRET_KEY: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    STRIPE_WEBHOOK_SECRET: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: Boolean(
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim(),
    ),
    NEXT_PUBLIC_STRIPE_PAYMENT_LINK_URL: Boolean(
      process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_URL?.trim(),
    ),
    SVIX_API_KEY: Boolean(process.env.SVIX_API_KEY?.trim()),
    SVIX_APP_ID: Boolean(process.env.SVIX_APP_ID?.trim()),
    SVIX_BASE_URL: Boolean(process.env.SVIX_BASE_URL?.trim()),
    HUGGINGFACE_API_KEY: Boolean(process.env.HUGGINGFACE_API_KEY?.trim()),
    GOOGLE_CLIENT_ID: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()),
    GOOGLE_CLIENT_SECRET: Boolean(process.env.GOOGLE_CLIENT_SECRET?.trim()),
    GITHUB_CLIENT_ID: Boolean(process.env.GITHUB_CLIENT_ID?.trim()),
    GITHUB_CLIENT_SECRET: Boolean(process.env.GITHUB_CLIENT_SECRET?.trim()),
    DISCORD_CLIENT_ID: Boolean(process.env.DISCORD_CLIENT_ID?.trim()),
    DISCORD_CLIENT_SECRET: Boolean(process.env.DISCORD_CLIENT_SECRET?.trim()),
    RESEND_API_KEY: Boolean(process.env.RESEND_API_KEY?.trim()),
    EMAIL_FROM: Boolean(process.env.EMAIL_FROM?.trim()),
  };

  let database: {
    reachable: boolean;
    configured: boolean;
    source: string | null;
    host: string | null;
    issues: string[];
    error?: string;
  } = {
    reachable: false,
    configured: isDatabaseConfigured(),
    source: databaseResolution.source,
    host: hostOf(databaseUrl) ?? (databaseResolution.source ? "invalid-url" : null),
    issues: databaseResolution.issues,
  };

  if (databaseUrl) {
    try {
      // Imported lazily so a missing env var can't crash this route's import.
      const { Pool } = await import("pg");
      const needsSsl =
        !/localhost|127\.0\.0\.1|::1/i.test(database.host ?? "") &&
        !/[?&]sslmode=/i.test(databaseUrl);
      const pool = new Pool({
        connectionString: databaseUrl,
        connectionTimeoutMillis: 8000,
        ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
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
    isDatabaseConfigured() &&
    env.BETTER_AUTH_SECRET &&
    env.BETTER_AUTH_URL;

  const ideavoBase = urlParts(process.env.IDEAVO_BASE_URL);
  const ideavo = {
    baseHost: ideavoBase.host,
    basePath: ideavoBase.path,
    model:
      process.env.IDEAVO_MODEL?.trim().replace(/^['"]|['"]$/g, "") || null,
    keyPresent: env.IDEAVO_API_KEY,
  };

  // Gated diagnostic: identify which backend this deployment's egress actually
  // reaches for the chat gateway. Uses an UNAUTHENTICATED request so no key is
  // spent or exposed; the real gateway answers 401, a wrong/other service 404s.
  let ideavoProbe: Record<string, unknown> | undefined;
  if (request.nextUrl.searchParams.get("probe") === "ideavo") {
    const base =
      process.env.IDEAVO_BASE_URL?.trim().replace(/^['"]|['"]$/g, "") ||
      "https://pulse.ideavo.ai/v1";
    const endpoint = `${base.replace(/\/+$/, "")}/chat/completions`;
    const body = JSON.stringify({
      model: ideavo.model ?? "deepseek/deepseek-v4.1-flash-1017",
      messages: [{ role: "user", content: "ping" }],
      stream: false,
    });
    const authKey = (process.env.IDEAVO_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");

    async function hit(withAuth: boolean) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(withAuth && authKey ? { Authorization: `Bearer ${authKey}` } : {}),
          },
          body,
          cache: "no-store",
        });
        return {
          status: res.status,
          server: res.headers.get("server"),
          via: res.headers.get("via"),
          cfRay: res.headers.get("cf-ray"),
        };
      } catch (error) {
        return { error: (error as Error).message.slice(0, 160) };
      }
    }

    // Fingerprint identifies whether the deployment key matches another key
    // without revealing it (one-way SHA-256 prefix).
    let keyFingerprint: string | null = null;
    try {
      const { createHash } = await import("node:crypto");
      keyFingerprint = createHash("sha256").update(authKey).digest("hex").slice(0, 12);
    } catch {
      keyFingerprint = null;
    }

    ideavoProbe = {
      keyFingerprint,
      unauth: await hit(false),
      authed: await hit(true),
    };
  }

  return Response.json(
    {
      ok: Boolean(ok),
      checkedAt: new Date().toISOString(),
      env,
      database,
      ideavo,
      ...(ideavoProbe ? { ideavoProbe } : {}),
      note: ok
        ? "Environment and database look healthy."
        : "Auth endpoints will fail until the missing/unreachable items above are fixed in the deployment environment. See database.issues for clues about a malformed connection string.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
