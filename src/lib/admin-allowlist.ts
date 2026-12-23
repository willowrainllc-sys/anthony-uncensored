import "server-only";

// Drop-in replacement for src/lib/admin-allowlist.ts.
// Same allowlist + normalization as deployed, PLUS the verified-email gate.
//
// SECURITY (the reason for this patch): admin was granted on email match
// alone (billing.ts getBillingStatus, /api/token role:"admin"). With
// Supabase "Confirm email" OFF, anyone can register an allowlisted address
// (e.g. an Anthony/Lily Gmail) with a password they choose and immediately
// receive unlimited access + an admin KMS token. Admin now requires a
// VERIFIED email: Supabase email_confirmed_at (confirmation link clicked,
// or Google/OAuth sign-in, which Supabase marks confirmed) or Better Auth
// emailVerified. Turn "Confirm email" ON in both Supabase projects too —
// defense in depth, and it stops unverified squatting on real addresses.

export const ADMIN_ALLOWLIST: readonly string[] = [
  "willow.rain.llc@gmail.com",
  "antmaestas19@gmail.com",
  "anthony.c.maestas19@gmail.com",
  "lilycronin9995@gmail.com",
  "lilydiane1995@gmail.com",
  // Selena — admin, email pending confirmation (use ADMIN_EMAILS).
];

export const ADMIN_PENDING_ASK: readonly string[] = ["Selena"];

/** Gmail dots ignored; plus-tags NOT stripped (see deployed original). */
export function normalizeAdminEmail(email: string | null | undefined): string {
  const value = (email ?? "").trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at <= 0) return value;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.replace(/\./g, "")}@gmail.com`;
  }
  return value;
}

function envAdminEmails(): string[] {
  const raw = [
    process.env.ADMIN_EMAILS,
    process.env.UNLIMITED_EMAILS,
    process.env.LILY_ADMIN_EMAIL,
  ]
    .filter(Boolean)
    .join(",");
  return raw
    .split(/[\s,;]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Email-only match. KEEP for display/copy only — never grant access or a
 * role from this alone. Use isVerifiedAdminUser for every gate.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const target = normalizeAdminEmail(email);
  if (!target.includes("@")) return false;
  const allowlist = [...ADMIN_ALLOWLIST, ...envAdminEmails()];
  return allowlist.some((entry) => normalizeAdminEmail(entry) === target);
}

export interface AdminCheckUser {
  email: string | null | undefined;
  /** Must be literally true — undefined/false never grants admin. */
  emailVerified?: boolean | null;
}

/** The only admin gate call sites should use. */
export function isVerifiedAdminUser(user: AdminCheckUser | null | undefined): boolean {
  if (!user || user.emailVerified !== true) return false;
  return isAdminEmail(user.email);
}

/** Convenience for AppSession-shaped objects. */
export function isAdminSession(
  session: { user: AdminCheckUser } | null | undefined,
): boolean {
  return isVerifiedAdminUser(session?.user);
}
