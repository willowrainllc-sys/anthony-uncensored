// Pure session resolution (injectable deps, unit-tested with mocks).
// session.ts wires the real Better Auth + Supabase implementations.
//
// Change vs deployed session.ts: AppSession.user now carries
// emailVerified + provider, and a broken/absent DATABASE_URL skips
// Better Auth entirely so the Supabase session is authoritative.

export interface AppSession {
  kind: "better-auth" | "supabase";
  user: {
    id: string;
    name: string;
    email: string;
    createdAt?: string;
    /** Required for admin. Undefined/false = never admin. */
    emailVerified: boolean;
    provider?: string;
  };
  ownerKey: string;
  accessToken?: string;
}

export interface SessionDeps {
  isDatabaseConfigured: () => boolean;
  betterAuthGetSession: (headers: Headers) => Promise<any | null>;
  getSupabaseSession: (headers: Headers) => Promise<any | null>;
}

function toIso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }
  return undefined;
}

export async function resolveSessionWith(
  headers: Headers,
  deps: SessionDeps,
): Promise<AppSession | null> {
  const cookieHeader = headers.get("cookie") ?? "";
  const hasBetterAuthCookie = cookieHeader.includes("better-auth.session");

  // Better Auth only when Postgres is actually configured (parseable URL)
  // and the caller even has its cookie. A DB outage falls through to
  // Supabase instead of failing the request.
  if (deps.isDatabaseConfigured() && hasBetterAuthCookie) {
    try {
      const better = await deps.betterAuthGetSession(headers);
      if (better?.user) {
        const id = String(better.user.id);
        return {
          kind: "better-auth",
          user: {
            id,
            name: better.user.name,
            email: better.user.email,
            createdAt: toIso(better.user.createdAt),
            emailVerified: better.user.emailVerified === true,
          },
          ownerKey: `better-auth:${id}`,
        };
      }
    } catch (error) {
      console.warn("[session] better-auth lookup failed:", (error as Error).message);
    }
  }

  try {
    const supabase = await deps.getSupabaseSession(headers);
    if (supabase?.user) {
      return {
        kind: "supabase",
        user: {
          id: supabase.user.id,
          name: supabase.user.name,
          email: supabase.user.email,
          createdAt: supabase.user.createdAt,
          emailVerified: supabase.user.emailVerified === true,
          provider: supabase.user.provider,
        },
        ownerKey: `supabase:${supabase.user.id}`,
        accessToken: supabase.accessToken,
      };
    }
  } catch (error) {
    console.warn("[session] supabase lookup failed:", (error as Error).message);
  }

  return null;
}
