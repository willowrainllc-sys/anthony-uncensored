import "server-only";
import { isDatabaseConfigured } from "./db-url";
import { getSupabaseSession } from "./supabase-auth";
import { resolveSessionWith, type AppSession } from "./session-core";

export type { AppSession };

/**
 * Same signature as deployed. Better Auth is imported lazily and only
 * touched when a parseable DATABASE_URL is seated, so a broken/absent
 * database can no longer break Supabase sign-in, chat, or quota.
 */
export async function resolveSession(headers: Headers): Promise<AppSession | null> {
  return resolveSessionWith(headers, {
    isDatabaseConfigured,
    betterAuthGetSession: async (h) => {
      const { auth } = await import("./auth");
      return auth.api.getSession({ headers: h });
    },
    getSupabaseSession: () => getSupabaseSession(),
  });
}
