/**
 * Resolves the Postgres connection string from whichever variable the hosting
 * integration populated. Vercel's Neon integration commonly sets POSTGRES_URL
 * (or POSTGRES_PRISMA_URL) instead of DATABASE_URL, and pasted values often
 * arrive wrapped in quotes or with stray whitespace. Both cases previously
 * produced a misleading "account service unavailable" error even though a
 * database existed, so the value is normalised before use.
 */
const CANDIDATES = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "NEON_DATABASE_URL",
  "POSTGRES_URL_NON_POOLING",
  "PG_URL",
  "SUPABASE_DB_URL",
  "DIRECT_URL",
] as const;

export type DatabaseUrlSource = (typeof CANDIDATES)[number];

export interface DatabaseUrlResolution {
  /** Name of the environment variable that held a value, if any. */
  source: DatabaseUrlSource | null;
  /** Normalised, usable connection string (empty when unusable). */
  url: string;
  /** Coarse, non-secret hints about what had to be fixed or is wrong. */
  issues: string[];
}

function normalise(raw: string): { url: string; issues: string[] } {
  const issues: string[] = [];
  let value = raw.trim();
  if (value !== raw) issues.push("outer_whitespace");

  let strippedQuotes = false;
  while (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
    strippedQuotes = true;
  }
  if (strippedQuotes) issues.push("surrounding_quotes");

  if (/^DATABASE_URL\s*=/i.test(value)) {
    value = value.replace(/^DATABASE_URL\s*=/i, "").trim();
    issues.push("env_assignment_prefix");
  }

  if (/[\r\n]/.test(value)) {
    value = value.replace(/[\r\n]+/g, "");
    issues.push("line_breaks_removed");
  }

  if (!/^postgres(?:ql)?:\/\//i.test(value)) {
    issues.push("missing_postgres_scheme");
    return { url: "", issues };
  }

  try {
    const parsed = new URL(value);
    if (!parsed.hostname) {
      issues.push("missing_host");
      return { url: "", issues };
    }
    if (/your[-_]?password|your[-_]?user|\[password\]|\[user\]/i.test(value)) {
      issues.push("placeholder_credentials");
    }
    if (/\\/.test(value)) issues.push("backslashes");
    return { url: value, issues };
  } catch {
    // Fall through and try to repair credentials that contain characters the
    // WHATWG URL parser rejects (#, ?, backslashes, …).
  }

  const match = value.match(/^(postgres(?:ql)?):\/\/([\s\S]*)$/i);
  if (!match) {
    issues.push("unparseable_url");
    return { url: "", issues };
  }

  const [, scheme, rest] = match;
  // The password may itself contain # or ?, so locate the userinfo separator
  // first and only then split the host from its path/query.
  const at = rest.lastIndexOf("@");
  if (at === -1) {
    issues.push("unparseable_url");
    return { url: "", issues };
  }

  const userinfo = rest.slice(0, at);
  const hostTail = rest.slice(at + 1);
  const hostEnd = hostTail.search(/[/?#]/);
  const host = hostEnd === -1 ? hostTail : hostTail.slice(0, hostEnd);
  const tail = hostEnd === -1 ? "" : hostTail.slice(hostEnd);
  if (!host || /[\s]/.test(host)) {
    issues.push("missing_host");
    return { url: "", issues };
  }

  const hostname = host.replace(/^\[[^\]]*\]/, "").split(":")[0];
  const portPart = host.includes(":") && !host.startsWith("[")
    ? host.slice(host.lastIndexOf(":") + 1)
    : "";
  if (portPart && !/^\d+$/.test(portPart)) issues.push("invalid_port");
  if (/^(host|hostname|your[-_]?host|port|user|username|password|db|database)$/i.test(hostname)) {
    issues.push("placeholder_host");
  }
  if (/[\[\]<>]|your[-_]?password|your[-_]?user/i.test(userinfo)) {
    issues.push("placeholder_credentials");
  }
  if (/\\/.test(value)) issues.push("backslashes");
  if (/[\[\]<>]/.test(host) || /[\[\]<>]/.test(tail)) {
    issues.push("brackets_in_host_or_query");
  }

  const colon = userinfo.indexOf(":");
  const user = colon === -1 ? userinfo : userinfo.slice(0, colon);
  const pass = colon === -1 ? "" : userinfo.slice(colon + 1);

  const encodePart = (part: string) =>
    part.replace(/%[0-9a-fA-F]{2}|[^A-Za-z0-9\-._~]/g, (token) =>
      token.length === 3 && token.startsWith("%")
        ? token.toUpperCase()
        : encodeURIComponent(token),
    );

  const repaired = `${scheme}://${encodePart(user)}${
    colon === -1 ? "" : `:${encodePart(pass)}`
  }@${host}${tail}`;

  try {
    const parsed = new URL(repaired);
    if (!parsed.hostname) {
      issues.push("missing_host");
      return { url: "", issues };
    }
    issues.push("repaired_credentials");
    return { url: repaired, issues };
  } catch {
    issues.push("unparseable_after_repair");
    issues.push("unparseable_url");
    return { url: "", issues };
  }
}

export function resolveDatabaseUrl(): DatabaseUrlResolution {
  for (const source of CANDIDATES) {
    const raw = process.env[source];
    if (!raw?.trim()) continue;
    const { url, issues } = normalise(raw);
    // A placeholder value ([YOUR-PASSWORD], your-host, ...) is present but
    // unusable: count it as not configured so the Supabase session path
    // takes over instead of every request failing down the Postgres path.
    const placeholder = issues.some(
      (issue) => issue === "placeholder_credentials" || issue === "placeholder_host",
    );
    return { source, url: placeholder ? "" : url, issues };
  }
  return { source: null, url: "", issues: ["not_configured"] };
}

export function getDatabaseUrlSource(): DatabaseUrlSource | null {
  return resolveDatabaseUrl().source;
}

export function getDatabaseUrl(): string {
  return resolveDatabaseUrl().url;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}
