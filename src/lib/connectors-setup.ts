import "server-only";
import { CONNECTOR_CATALOG } from "./connectors-catalog";
import {
  API_KEY_URLS,
  OAUTH_PROVIDERS,
  oauthCreds,
  oauthReady,
  oauthSetupEnv,
} from "./connectors-oauth";
import { CONNECTOR_TOOLS } from "./connector-tools";

/**
 * Connector setup checklist (CONNECTORS-WIRED-1).
 *
 * Honest per-provider state for the owner: which env NAMES are missing
 * (never values), the exact redirect URIs to register for BOTH domains,
 * and the owner steps to seat a provider app. Grants stay per-domain:
 * each domain has its own vault cookies, so a user connects separately
 * on anthonyuncensored.com and freechatuncensored.com even though the
 * provider app and env names are shared.
 */

export const CONNECTORS_WIRED_MARKER = "CONNECTORS-WIRED-1";

export const CONNECTOR_DOMAINS = [
  "https://anthonyuncensored.com",
  "https://freechatuncensored.com",
] as const;

/** Priority connectors that must always be present with tools or an exact block. */
export const PRIORITY_CONNECTOR_IDS = [
  "gmail",
  "google-calendar",
  "google-drive",
  "google-docs",
  "google-sheets",
  "outlook",
  "outlook-calendar",
  "instagram",
  "facebook",
  "messenger",
  "threads",
  "canva",
  "figma",
  "github",
  "lovable",
  "replit",
  "vercel",
  "shopify",
  "stripe",
  "wix",
  "square",
  "supabase",
  "plaid",
  "philips-hue",
] as const;

/**
 * Exact blocks: no fake paste-token path and no fake tool for these.
 * The dashboard shows the reason; the API refuses to save a key.
 */
export const BLOCKED_CONNECTORS: Record<string, string> = {
  // BRIDGE-1: generic paste flow blocked on purpose - token is env-only; use the Vision card.
  "vision-visio":
    "Env-only bridge: seat BRIDGE_TOKEN + VISION_BRIDGE_URL in Vercel Production (same BRIDGE_TOKEN on the Vision host), then use the Vision (Visio) card on this page. The token is never pasted into the UI; status stays honest not-seated until both env vars seat and Vision answers.",
  lovable:
    "Blocked: Lovable has no documented public personal-token REST API for listing/reading projects, so there is no real token to paste and no tool to run. Needs an official Lovable OAuth/API grant before Connect can light up.",
  replit:
    "Blocked: Replit has no documented public personal-token REST API for listing/reading Repls, so there is no real token to paste and no tool to run. Needs an official Replit OAuth/API grant before Connect can light up.",
  "philips-hue":
    "Blocked (remote bridge): Hue control from this server needs a Hue Remote API app (developers.meethue.com) plus a bridge username created against the home bridge — a pasted key alone cannot reach a bridge behind a home router. Seat HUE_OAUTH_CLIENT_ID/HUE_OAUTH_CLIENT_SECRET and wire the remote OAuth + bridge-username flow before Connect can light up.",
};

/** Extra env names a connector needs beyond its OAuth client pair. */
const EXTRA_ENV: Record<string, string[]> = {
  plaid: ["PLAID_CLIENT_ID", "PLAID_SECRET", "PLAID_ENV"],
  "philips-hue": ["HUE_OAUTH_CLIENT_ID", "HUE_OAUTH_CLIENT_SECRET"],
};

const OWNER_STEPS: Record<string, string[]> = {
  google: [
    "Create one Google Cloud OAuth web app; enable Gmail, Calendar, Drive, Docs and Sheets APIs.",
    "Register BOTH redirect URIs below (one per connector per domain) in that app.",
    "Seat GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy.",
    "Each user taps Connect on each domain and grants with their own Google account (grants are per-domain).",
  ],
  microsoft: [
    "Register one Microsoft Entra app (personal + work accounts) with Mail.Read / Calendars.Read delegated scopes.",
    "Register BOTH redirect URIs below in that app.",
    "Seat MICROSOFT_OAUTH_CLIENT_ID and MICROSOFT_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy.",
    "Each user taps Connect on each domain and grants with their own Microsoft account.",
  ],
  meta: [
    "Create one Meta app with Facebook Login; add pages_show_list / pages_messaging / pages_read_engagement for Messenger and Pages reads (Meta app review may be required for other users).",
    "Register BOTH redirect URIs below as Valid OAuth Redirect URIs.",
    "Seat META_OAUTH_CLIENT_ID and META_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy. Short-lived tokens are exchanged for long-lived tokens in the callback.",
    "Each user taps Connect on each domain and grants with their own Facebook account.",
  ],
  instagram: [
    "Create an Instagram API app (separate app id/secret from the Facebook app — do not reuse META_*).",
    "Register BOTH redirect URIs below.",
    "Seat INSTAGRAM_OAUTH_CLIENT_ID and INSTAGRAM_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy. Tokens are exchanged long-lived in the callback.",
  ],
  threads: [
    "Create a Threads API app (separate app id/secret).",
    "Register BOTH redirect URIs below.",
    "Seat THREADS_OAUTH_CLIENT_ID and THREADS_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy. Tokens are exchanged long-lived in the callback.",
  ],
  shopify: [
    "Create a Shopify custom/public app with read_products and read_orders scopes.",
    "Register BOTH redirect URIs below as Allowed redirection URLs.",
    "Seat SHOPIFY_OAUTH_CLIENT_ID and SHOPIFY_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy.",
    "User enters their shop name (mystore or mystore.myshopify.com) on the Connectors page, then grants; callback HMAC is verified and the shop host is stored with the grant.",
  ],
  plaid: [
    "Needs setup: Plaid has no paste-a-key connect — it needs Plaid Link in the browser plus server env.",
    "Seat PLAID_CLIENT_ID, PLAID_SECRET and PLAID_ENV (sandbox/development/production) in BOTH Vercel projects.",
    "Until Link is wired, the only honest path is plaid.balances with a Plaid access_token the owner obtained via Link elsewhere, pasted on the Connectors page; balances are never faked.",
  ],
  wix: [
    "No OAuth app needed: user creates a Wix API key (Wix dashboard > Settings > API Keys) with site-read permission.",
    "Paste as accountId:apiKey on the Connectors page (account id is in the Wix dashboard URL / API key page).",
  ],
};

function ownerStepsFor(id: string): string[] {
  const provider = OAUTH_PROVIDERS[id];
  if (id === "plaid") return OWNER_STEPS.plaid;
  if (id === "wix") return OWNER_STEPS.wix;
  if (BLOCKED_CONNECTORS[id]) return [BLOCKED_CONNECTORS[id]];
  if (!provider) {
    return [
      API_KEY_URLS[id]
        ? `No OAuth app needed: user gets a token at ${API_KEY_URLS[id]} and pastes it on the Connectors page (encrypted, never in chat).`
        : "No OAuth app needed: user pastes their API key/token on the Connectors page (encrypted, never in chat).",
    ];
  }
  const family =
    provider.env === "GOOGLE"
      ? "google"
      : provider.env === "MICROSOFT"
        ? "microsoft"
        : provider.env === "META"
          ? "meta"
          : provider.env === "INSTAGRAM"
            ? "instagram"
            : provider.env === "THREADS"
              ? "threads"
              : id === "shopify"
                ? "shopify"
                : null;
  if (family) return OWNER_STEPS[family];
  return [
    `Create the ${id} OAuth app and register BOTH redirect URIs below.`,
    `Seat ${provider.env}_OAUTH_CLIENT_ID and ${provider.env}_OAUTH_CLIENT_SECRET in BOTH Vercel projects, then redeploy.`,
    "Each user taps Connect on each domain and grants (grants are per-domain).",
  ];
}

export interface ConnectorSetup {
  id: string;
  name: string;
  logoUrl: string | null;
  authType: "oauth" | "api-key" | "blocked" | "needs-setup";
  oauthReady: boolean;
  /** env NAMES still missing (values are never returned) */
  missingEnv: string[];
  redirectUris: string[];
  setupChecklist: string[];
  blockedReason: string | null;
  tools: string[];
  apiKeyUrl: string | null;
}

export function connectorSetup(id: string): ConnectorSetup | null {
  const def = CONNECTOR_CATALOG.find((c) => c.id === id);
  if (!def) return null;
  const provider = OAUTH_PROVIDERS[id];
  const blockedReason = BLOCKED_CONNECTORS[id] ?? provider?.unsupported ?? null;
  const envNames = [
    ...(provider && !provider.unsupported ? oauthSetupEnv(id) : []),
    ...(EXTRA_ENV[id] ?? []),
  ];
  // A seated pair under either naming counts as present (oauthCreds
  // accepts <ENV>_OAUTH_CLIENT_ID or <ENV>_CLIENT_ID).
  const pairSeated = provider ? Boolean(oauthCreds(id)) : false;
  const missingEnv = envNames.filter((name) => {
    if (pairSeated && /_OAUTH_CLIENT_(ID|SECRET)$/.test(name)) return false;
    return !process.env[name]?.trim();
  });
  const authType: ConnectorSetup["authType"] = BLOCKED_CONNECTORS[id]
    ? "blocked"
    : id === "plaid"
      ? "needs-setup"
      : provider && !provider.unsupported
        ? "oauth"
        : "api-key";
  return {
    id,
    name: def.name,
    logoUrl: def.domain
      ? `https://www.google.com/s2/favicons?domain=${def.domain}&sz=64`
      : null,
    authType,
    oauthReady: oauthReady(id),
    missingEnv,
    redirectUris:
      authType === "oauth"
        ? CONNECTOR_DOMAINS.map(
            (origin) => `${origin}/api/connectors/oauth/${id}/callback`,
          )
        : [],
    setupChecklist: ownerStepsFor(id),
    blockedReason,
    tools: CONNECTOR_TOOLS.filter((t) => t.connectorId === id).map((t) => t.id),
    apiKeyUrl: API_KEY_URLS[id] ?? null,
  };
}

export function allConnectorSetup(): ConnectorSetup[] {
  return CONNECTOR_CATALOG.map((c) => connectorSetup(c.id)!).filter(Boolean);
}
