import "server-only";
import { auth } from "./auth";
import { getSupabaseSession } from "./supabase-auth";

export interface AppSession {
  kind: "better-auth" | "supabase";
  user: {
    id: string;
    name: string;
    email: string;
    /** ISO timestamp of account creation; drives the free-trial window. */
    createdAt?: string;
  };
  /** Stable, provider-namespaced key used to own purchases. */
  ownerKey: string;
  /** Only present for Supabase sessions; used for row-level security. */
  accessToken?: string;
}

function toIso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }
  return undefined;
}

/**
 * Resolves the signed-in user from either the existing Better Auth session
 * (email/password and configured OAuth providers) or the Supabase Auth session
 * created by the Google button. Better Auth takes precedence so existing
 * sessions keep working exactly as before.
 */
export async function resolveSession(headers: Headers): Promise<AppSession | null> {
  const better = await auth.api.getSession({ headers });
  if (better) {
    const id = better.user.id;
    return {
      kind: "better-auth",
      user: {
        id,
        name: better.user.name,
        email: better.user.email,
        createdAt: toIso(better.user.createdAt),
      },
      ownerKey: `better-auth:${id}`,
    };
  }

  const supabase = await getSupabaseSession();
  if (supabase) {
    return {
      kind: "supabase",
      user: {
        id: supabase.user.id,
        name: supabase.user.name,
        email: supabase.user.email,
        createdAt: supabase.user.createdAt,
      },
      ownerKey: `supabase:${supabase.user.id}`,
      accessToken: supabase.accessToken,
    };
  }

  return null;
}
