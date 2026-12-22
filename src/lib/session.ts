import "server-only";
import { auth } from "./auth";
import { getSupabaseSession } from "./supabase-auth";

export interface AppSession {
  kind: "better-auth" | "supabase";
  user: {
    id: string;
    name: string;
    email: string;
  };
  /** Only present for Supabase sessions; used for row-level security. */
  accessToken?: string;
}

/**
 * Resolves the signed-in user from either the existing Better Auth session
 * (email/password and configured OAuth providers) or the Supabase Auth session
 * created by the Google button. Better Auth takes precedence so existing
 * sessions keep working exactly as before.
 */
export async function resolveSession(headers: Headers): Promise<AppSession | null> {
  const better = await auth.api.getSession({ headers }).catch(() => null);
  if (better) {
    return {
      kind: "better-auth",
      user: {
        id: better.user.id,
        name: better.user.name,
        email: better.user.email,
      },
    };
  }

  const supabase = await getSupabaseSession().catch(() => null);
  if (supabase) {
    return {
      kind: "supabase",
      user: supabase.user,
      accessToken: supabase.accessToken,
    };
  }

  return null;
}
