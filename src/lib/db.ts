import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as authSchema from "./auth-schema";
import * as chatSchema from "./chat-schema";
import * as billingSchema from "./billing-schema";
import { getDatabaseUrl } from "./db-url";

const globalForDb = globalThis as unknown as {
  pool?: Pool;
};

function poolConfig(): PoolConfig {
  const url = getDatabaseUrl();
  if (!url) {
    // No database configured: connect to a dead local address with a short
    // timeout so accidental queries fail fast instead of hanging for 30s.
    return {
      connectionString: "postgres://unconfigured:unconfigured@127.0.0.1:1/unconfigured",
      max: 1,
      connectionTimeoutMillis: 1000,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
    };
  }

  let needsSsl = false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    needsSsl = !local && !parsed.searchParams.has("sslmode");
  } catch {
    needsSsl = false;
  }

  return {
    connectionString: url,
    // Serverless instances should keep the pool small; Neon also benefits
    // from releasing idle connections quickly.
    max: 4,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 8_000,
    allowExitOnIdle: true,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

const pool = globalForDb.pool ?? new Pool(poolConfig());

pool.on("error", (error) => {
  console.error("[db] idle client error:", error.message);
});

globalForDb.pool = pool;

export const db = drizzle(pool, {
  schema: { ...authSchema, ...chatSchema, ...billingSchema },
});
