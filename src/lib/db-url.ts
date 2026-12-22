/**
 * Resolves the Postgres connection string from whichever variable the hosting
 * integration populated. Vercel's Neon integration commonly sets POSTGRES_URL
 * (or POSTGRES_PRISMA_URL) instead of DATABASE_URL, which previously produced a
 * misleading "account service unavailable" error even when a database existed.
 */
const CANDIDATES = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "NEON_DATABASE_URL",
  "POSTGRES_URL_NON_POOLING",
  "PG_URL",
] as const;

export type DatabaseUrlSource = (typeof CANDIDATES)[number];

export function getDatabaseUrlSource(): DatabaseUrlSource | null {
  for (const name of CANDIDATES) {
    if (process.env[name]?.trim()) return name;
  }
  return null;
}

export function getDatabaseUrl(): string {
  const source = getDatabaseUrlSource();
  return source ? process.env[source]!.trim() : "";
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}
