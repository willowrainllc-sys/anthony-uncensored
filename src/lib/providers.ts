import "server-only";
import { envValue } from "./env";

export type SocialProviderId =
  | "google"
  | "github"
  | "discord"
  | "facebook"
  | "microsoft"
  | "apple";

export interface ProviderDefinition {
  id: SocialProviderId;
  label: string;
  /** Env vars that must all be present for the button to render. */
  env: readonly string[];
}

/**
 * Providers surfaced in the UI, in display order. A provider only renders when
 * every env var listed here is set, so the login card never shows a button that
 * would fail on click.
 */
export const PROVIDER_DEFINITIONS: readonly ProviderDefinition[] = [
  { id: "google", label: "Google", env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] },
  { id: "github", label: "GitHub", env: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"] },
  { id: "discord", label: "Discord", env: ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET"] },
  {
    id: "facebook",
    label: "Facebook",
    env: ["FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET"],
  },
  {
    id: "microsoft",
    label: "Microsoft",
    env: ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"],
  },
  {
    id: "apple",
    label: "Apple",
    env: ["APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET"],
  },
] as const;

function env(...names: string[]) {
  const values = names.map((name) => envValue(name));
  return values.every(Boolean) ? values : null;
}

/**
 * Builds the Better Auth `socialProviders` object from whichever providers have
 * complete credentials. Providers with missing env vars are silently skipped.
 */
export function buildSocialProviders() {
  const providers: Record<string, Record<string, unknown>> = {};

  const google = env("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  if (google) {
    providers.google = { clientId: google[0], clientSecret: google[1] };
  }

  const github = env("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET");
  if (github) {
    providers.github = { clientId: github[0], clientSecret: github[1] };
  }

  const discord = env("DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET");
  if (discord) {
    providers.discord = { clientId: discord[0], clientSecret: discord[1] };
  }

  const facebook = env("FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET");
  if (facebook) {
    providers.facebook = { clientId: facebook[0], clientSecret: facebook[1] };
  }

  const microsoft = env("MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET");
  if (microsoft) {
    providers.microsoft = {
      clientId: microsoft[0],
      clientSecret: microsoft[1],
      ...(process.env.MICROSOFT_TENANT_ID?.trim()
        ? { tenantId: process.env.MICROSOFT_TENANT_ID.trim() }
        : {}),
    };
  }

  const apple = env("APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET");
  if (apple) {
    providers.apple = {
      clientId: apple[0],
      clientSecret: apple[1],
      ...(process.env.APPLE_APP_BUNDLE_IDENTIFIER?.trim()
        ? { appBundleIdentifier: process.env.APPLE_APP_BUNDLE_IDENTIFIER.trim() }
        : {}),
    };
  }

  return providers;
}

/** IDs of the providers that are actually configured on this deployment. */
export function getEnabledProviders(): SocialProviderId[] {
  return PROVIDER_DEFINITIONS.filter((definition) =>
    definition.env.every((name) => Boolean(envValue(name))),
  ).map((definition) => definition.id);
}
