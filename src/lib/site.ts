import { DEFAULT_SITE_URL } from "./branding";
import { envValue } from "./env";

export { DEFAULT_SITE_URL };

/**
 * The app's public origin, used for canonical URLs, Open Graph tags and auth
 * redirects. Set NEXT_PUBLIC_SITE_URL (or BETTER_AUTH_URL) per deployment;
 * it defaults to the production domain.
 */
export function getSiteUrl() {
  const raw =
    envValue("NEXT_PUBLIC_SITE_URL") ||
    envValue("BETTER_AUTH_URL") ||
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

const HOST_RE = /^[a-z0-9.-]+(?::\d+)?$/i;

/**
 * Origin of the incoming request, preferring the proxy's forwarded headers so
 * requests arriving through the sandbox preview proxy still redirect back to
 * the public host instead of an internal localhost address.
 */
export function getRequestOrigin(request: Request): string {
  const headers = request.headers;
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || headers.get("host")?.trim() || "";
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const proto =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : new URL(request.url).protocol.replace(":", "");
  if (host && HOST_RE.test(host)) return `${proto}://${host}`;
  try {
    return new URL(request.url).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/** Only allow same-site relative paths as post-login destinations. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.includes("\\") || /[\u0000-\u001f]/.test(value)) return "/";
  return value;
}

/**
 * The address a provider must redirect back to after OAuth. Better Auth serves
 * every provider's callback at `/api/auth/callback/<provider>`.
 */
export function getProviderCallbackUrl(provider: string) {
  return `${getSiteOrigin()}/api/auth/callback/${provider}`;
}

/**
 * Origins Better Auth will accept on state-changing requests. The production
 * domain is always allowed; preview hosts and localhost are included so the
 * same build works in the sandbox and behind the preview proxy.
 */
export function getTrustedOrigins() {
  const fromEnv = envValue("BETTER_AUTH_TRUSTED_ORIGINS")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return Array.from(
    new Set([
      getSiteOrigin(),
      "https://anthonyuncensored.com",
      "https://www.anthonyuncensored.com",
      "https://freechatuncensored.com",
      "https://www.freechatuncensored.com",
      "*.e2b.app",
      "http://localhost:*",
      ...fromEnv,
    ]),
  );
}
