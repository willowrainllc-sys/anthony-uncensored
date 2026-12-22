import "server-only";

/**
 * Admin / unlimited allowlist — shared by Anthony Uncensored and
 * Freechat Uncensored (same codebase, env-branded deployments).
 *
 * Screened as admin, unlimited out the gate (no free-quota wall, no
 * subscription needed):
 *   - Anthony's Gmail accounts on file (below)
 *   - Selena (admin) — no email on file yet, so none is invented here.
 *     Seat hers via the ADMIN_EMAILS env var (comma-separated) in both
 *     Vercel projects, or add it below once Anthony confirms the address.
 *   - Lily — PENDING / ASK: her email is not on file and must not be
 *     invented. Once Anthony/Lily confirm it, seat it via ADMIN_EMAILS
 *     (or LILY_ADMIN_EMAIL) in both projects and she is unlimited
 *     immediately, no code change needed.
 *
 * Extra admins can always be added without a deploy:
 *   ADMIN_EMAILS="a@example.com,b@example.com"
 *   UNLIMITED_EMAILS="c@example.com"   (alias, same effect)
 *   LILY_ADMIN_EMAIL="…"               (Lily, once confirmed)
 */
export const ADMIN_ALLOWLIST: readonly string[] = [
  // Anthony Maestas — Gmail accounts on file
  "willow.rain.llc@gmail.com",
  "antmaestas19@gmail.com",
  "anthony.c.maestas19@gmail.com",
  // Selena — admin, email pending confirmation (use ADMIN_EMAILS).
  // Lily Maestas — pending/ask, email not on file (use LILY_ADMIN_EMAIL).
];

/** People Anthony asked to screen as admin whose email is still needed. */
export const ADMIN_PENDING_ASK: readonly string[] = ["Lily Maestas", "Selena"];

/**
 * Canonical form for comparison: lowercase/trim, and for Gmail /
 * Googlemail addresses dots in the local part are ignored by Google,
 * so "willowrainllc@" and "willow.rain.llc@" are the same account.
 * Plus-tags are NOT stripped — an unverified "+tag" signup must not
 * inherit admin.
 */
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

/** True when this signed-in email is screened as admin / unlimited. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const target = normalizeAdminEmail(email);
  if (!target.includes("@")) return false;
  const allowlist = [...ADMIN_ALLOWLIST, ...envAdminEmails()];
  return allowlist.some((entry) => normalizeAdminEmail(entry) === target);
}
