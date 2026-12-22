const DEFAULT_SITE_URL = "https://anthonyuncensored.com";

/**
 * The app's public origin, used for canonical URLs, Open Graph tags and auth
 * redirects. Set NEXT_PUBLIC_SITE_URL (or BETTER_AUTH_URL) per deployment;
 * it defaults to the production domain.
 */
export function getSiteUrl() {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, "");
}

export function getSiteOrigin() {
  try {
    return new URL(getSiteUrl()).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/**
 * Origins Better Auth will accept on state-changing requests. The production
 * domain is always allowed; preview hosts and localhost are included so the
 * same build works in the sandbox and behind the preview proxy.
 */
export function getTrustedOrigins() {
  const fromEnv = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return Array.from(
    new Set([
      getSiteOrigin(),
      "https://www.anthonyuncensored.com",
      "*.e2b.app",
      "http://localhost:4000",
      ...fromEnv,
    ]),
  );
}
