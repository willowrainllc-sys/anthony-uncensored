import "server-only";

/**
 * OAuth / MCP-style connector flows, own branding.
 *
 * Pattern (like Notion MCP connect): Connect button -> provider login
 * (Google account chooser etc.) -> workspace/account select -> permissions
 * screen -> Continue/grant -> callback -> connected status in dashboard.
 *
 * A provider only goes live when its OAuth app credentials are seated in
 * the deployment env (<PROVIDER>_OAUTH_CLIENT_ID / _CLIENT_SECRET).
 * Until then the dashboard says "Needs app setup" and offers the API-key
 * path where the provider supports one. No fake connected status.
 *
 * Redirect URI to register in each provider app:
 *   https://<domain>/api/connectors/oauth/<connector-id>/callback
 *
 * MCP-FULLSCOPE-1 scope policy (Anthony, 2026-12-25): request the full
 * official read+write scopes each provider publishes — not read-only —
 * so an approved agent action is not blocked by a missing scope. A
 * granted scope never bypasses approval: every write still goes through
 * the approval gate (propose_* MCP tools / in-app approve, executed:false
 * until the signed-in owner approves). Providers may require the scope
 * to be enabled in their app console and/or app review/verification
 * (e.g. Google restricted scopes, Meta advanced access) before consent
 * succeeds; until then the connector honestly shows setup/review state
 * instead of fake-connected. Providers with scopes: [] below (Notion,
 * Box, Calendly, Zoom) grant by workspace/app configuration, not by a
 * scope string — full access is whatever the owner grants there.
 */
export const OAUTH_SCOPE_POLICY =
  "Full official read+write scopes requested where the provider " +
  "publishes them; workspace-grant providers (Notion/Box/Calendly/Zoom) " +
  "use owner grant instead of scope strings. Provider app enablement/" +
  "review may be required. Scopes never bypass the owner approval gate: " +
  "writes stay executed:false until the signed-in owner approves in-app.";

export interface OAuthProvider {
  /** env prefix, e.g. NOTION -> NOTION_OAUTH_CLIENT_ID */
  env: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  /** extra authorize params (workspace select, consent, offline access) */
  authorizeParams?: Record<string, string>;
  /** token exchange auth style */
  tokenAuth?: "body" | "basic";
  /** userinfo/workspace endpoint used to verify + label the connection */
  userinfoUrl?: string;
  userinfoLabel?: (data: Record<string, unknown>) => string | undefined;
  /** MCP server endpoint when the provider publishes one */
  mcpUrl?: string;
  /** provider requires PKCE S256 (Canva) */
  pkce?: boolean;
  /** OAuth1.0a providers cannot use this OAuth2 flow (Evernote) */
  unsupported?: string;
  /** userinfo HTTP method when the label endpoint is not a plain GET */
  userinfoMethod?: "GET" | "POST";
}

const google = (scopes: string[]): OAuthProvider => ({
  env: "GOOGLE",
  pkce: true,
  authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: "https://oauth2.googleapis.com/token",
  scopes: ["openid", "email", "profile", ...scopes],
  authorizeParams: { access_type: "offline", prompt: "consent select_account" },
  userinfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
  userinfoLabel: (d) => (typeof d.email === "string" ? d.email : undefined),
});
const microsoft = (scopes: string[]): OAuthProvider => ({
  env: "MICROSOFT",
  pkce: true,
  authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  scopes: ["openid", "email", "profile", "offline_access", ...scopes],
  authorizeParams: { prompt: "select_account" },
  userinfoUrl: "https://graph.microsoft.com/v1.0/me",
  userinfoLabel: (d) =>
    typeof d.mail === "string" ? d.mail : typeof d.userPrincipalName === "string" ? d.userPrincipalName : undefined,
});
const meta = (scopes: string[]): OAuthProvider => ({
  env: "META",
  authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
  tokenUrl: "https://graph.facebook.com/v21.0/oauth/access_token",
  scopes,
  userinfoUrl: "https://graph.facebook.com/me?fields=id,name",
  userinfoLabel: (d) => (typeof d.name === "string" ? d.name : undefined),
});

export const OAUTH_PROVIDERS: Record<string, OAuthProvider> = {
  // Google workspace family — one Google OAuth app, per-connector scopes.
  gmail: google(["https://mail.google.com/"]), // full Gmail (read/compose/send/modify/delete); restricted scope, Google verification may be required
  "google-calendar": google(["https://www.googleapis.com/auth/calendar"]), // full calendar read/write
  "google-drive": google(["https://www.googleapis.com/auth/drive"]), // full Drive read/write
  "google-docs": google(["https://www.googleapis.com/auth/documents", "https://www.googleapis.com/auth/drive"]), // full Docs + Drive (search/create/edit)
  "google-sheets": google(["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive"]), // full Sheets + Drive
  "google-contacts": google(["https://www.googleapis.com/auth/contacts"]), // full contacts read/write
  "google-tasks": google(["https://www.googleapis.com/auth/tasks"]), // full tasks read/write
  "google-slides": google(["https://www.googleapis.com/auth/presentations", "https://www.googleapis.com/auth/drive"]), // full Slides + Drive
  "google-forms": google(["https://www.googleapis.com/auth/forms.body", "https://www.googleapis.com/auth/forms.responses.readonly"]), // create/edit forms + read responses
  // Microsoft family.
  outlook: microsoft(["Mail.ReadWrite", "Mail.Send"]), // full mail read/write/send
  "outlook-calendar": microsoft(["Calendars.ReadWrite"]),
  "outlook-contacts": microsoft(["Contacts.ReadWrite"]),
  // Notion — hosted MCP + classic OAuth share the workspace-grant pattern.
  notion: {
    env: "NOTION",
    authorizeUrl: "https://api.notion.com/v1/oauth/authorize",
    tokenUrl: "https://api.notion.com/v1/oauth/token",
    scopes: [],
    authorizeParams: { owner: "user" },
    tokenAuth: "basic",
    mcpUrl: "https://mcp.notion.com/mcp",
    userinfoLabel: (d) =>
      typeof d.workspace_name === "string" ? d.workspace_name : undefined,
  },
  github: {
    env: "GITHUB",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scopes: ["read:user", "user:email", "repo", "workflow", "gist"], // repo=full private+public repo read/write
    userinfoUrl: "https://api.github.com/user",
    userinfoLabel: (d) => (typeof d.login === "string" ? d.login : undefined),
    mcpUrl: "https://api.githubcopilot.com/mcp/",
  },
  slack: {
    env: "SLACK",
    authorizeUrl: "https://slack.com/oauth/v2/authorize",
    tokenUrl: "https://slack.com/api/oauth.v2.access",
    scopes: ["channels:read", "channels:history", "groups:read", "groups:history", "im:read", "im:history", "im:write", "users:read", "chat:write", "chat:write.public", "files:read", "files:write", "reactions:write", "pins:write"],
    userinfoLabel: (d) => {
      const team = d.team as { name?: string } | undefined;
      return team?.name;
    },
    mcpUrl: "https://mcp.slack.com/mcp",
  },
  dropbox: {
    env: "DROPBOX",
    authorizeUrl: "https://www.dropbox.com/oauth2/authorize",
    tokenUrl: "https://api.dropboxapi.com/oauth2/token",
    scopes: ["account_info.read", "files.metadata.read", "files.metadata.write", "files.content.read", "files.content.write", "sharing.read", "sharing.write"],
    authorizeParams: { token_access_type: "offline" },
    pkce: true,
    userinfoUrl: "https://api.dropboxapi.com/2/users/get_current_account",
    userinfoMethod: "POST",
    userinfoLabel: (d) => (typeof d.email === "string" ? d.email : undefined),
  },
  linear: {
    env: "LINEAR",
    authorizeUrl: "https://linear.app/oauth/authorize",
    tokenUrl: "https://api.linear.app/oauth/token",
    scopes: ["read", "write"],
    authorizeParams: { prompt: "consent" },
    mcpUrl: "https://mcp.linear.app/mcp",
  },
  asana: {
    env: "ASANA",
    authorizeUrl: "https://app.asana.com/-/oauth_authorize",
    tokenUrl: "https://app.asana.com/-/oauth_token",
    scopes: ["default"],
    mcpUrl: "https://mcp.asana.com/sse",
    userinfoUrl: "https://app.asana.com/api/1.0/users/me",
    userinfoLabel: (d) => (d.data as { email?: string } | undefined)?.email,
  },
  figma: {
    env: "FIGMA",
    authorizeUrl: "https://www.figma.com/oauth",
    tokenUrl: "https://api.figma.com/v1/oauth/token",
    scopes: ["file_read", "file_write"],
    userinfoUrl: "https://api.figma.com/v1/me",
    userinfoLabel: (d) => (typeof d.email === "string" ? d.email : undefined),
  },
  canva: {
    env: "CANVA",
    authorizeUrl: "https://www.canva.com/api/oauth/authorize",
    tokenUrl: "https://api.canva.com/rest/v1/oauth/token",
    scopes: ["design:content:read", "design:content:write", "design:meta:read", "asset:read", "asset:write", "profile:read"],
    tokenAuth: "basic",
    pkce: true,
  },
  zoom: {
    env: "ZOOM",
    authorizeUrl: "https://zoom.us/oauth/authorize",
    tokenUrl: "https://zoom.us/oauth/token",
    scopes: [],
    tokenAuth: "basic",
    userinfoUrl: "https://api.zoom.us/v2/users/me",
    userinfoLabel: (d) => (typeof d.email === "string" ? d.email : undefined),
  },
  hubspot: {
    env: "HUBSPOT",
    authorizeUrl: "https://app.hubspot.com/oauth/authorize",
    tokenUrl: "https://api.hubapi.com/oauth/v1/token",
    scopes: ["crm.objects.contacts.read", "crm.objects.contacts.write", "crm.objects.companies.read", "crm.objects.companies.write", "crm.objects.deals.read", "crm.objects.deals.write", "crm.objects.tickets.read", "crm.objects.tickets.write"],
    mcpUrl: "https://mcp.hubspot.com",
  },
  atlassian: {
    env: "ATLASSIAN",
    authorizeUrl: "https://auth.atlassian.com/authorize",
    tokenUrl: "https://auth.atlassian.com/oauth/token",
    scopes: ["read:jira-work", "write:jira-work", "read:jira-user", "read:confluence-content.all", "write:confluence-content", "offline_access"],
    authorizeParams: { audience: "api.atlassian.com", prompt: "consent" },
    mcpUrl: "https://mcp.atlassian.com/v1/sse",
    userinfoUrl: "https://api.atlassian.com/me",
    userinfoLabel: (d) =>
      typeof d.email === "string" ? d.email : typeof d.name === "string" ? d.name : undefined,
  },
  box: {
    env: "BOX",
    authorizeUrl: "https://account.box.com/api/oauth2/authorize",
    tokenUrl: "https://api.box.com/oauth2/token",
    scopes: [],
    userinfoUrl: "https://api.box.com/2.0/users/me",
    userinfoLabel: (d) =>
      typeof d.login === "string" ? d.login : typeof d.name === "string" ? d.name : undefined,
  },
  evernote: {
    env: "EVERNOTE",
    unsupported: "Evernote uses OAuth 1.0a, not OAuth2 — use a developer token via API key instead.",
    authorizeUrl: "https://www.evernote.com/OAuth.action",
    tokenUrl: "https://www.evernote.com/oauth",
    scopes: [],
  },
  todoist: {
    env: "TODOIST",
    authorizeUrl: "https://todoist.com/oauth/authorize",
    tokenUrl: "https://todoist.com/oauth/access_token",
    scopes: ["data:read_write", "data:delete", "project:delete"],
  },
  calendly: {
    env: "CALENDLY",
    authorizeUrl: "https://auth.calendly.com/oauth/authorize",
    tokenUrl: "https://auth.calendly.com/oauth/token",
    scopes: [],
    tokenAuth: "basic",
    userinfoUrl: "https://api.calendly.com/users/me",
    userinfoLabel: (d) => (d.resource as { email?: string } | undefined)?.email,
  },
  typeform: {
    env: "TYPEFORM",
    authorizeUrl: "https://api.typeform.com/oauth/authorize",
    tokenUrl: "https://api.typeform.com/oauth/token",
    scopes: ["forms:read", "forms:write", "responses:read", "webhooks:read", "webhooks:write", "accounts:read", "images:read", "images:write", "themes:read", "themes:write", "workspaces:read", "workspaces:write"],
    userinfoUrl: "https://api.typeform.com/me",
    userinfoLabel: (d) => (typeof d.email === "string" ? d.email : undefined),
  },
  gumroad: {
    env: "GUMROAD",
    authorizeUrl: "https://gumroad.com/oauth/authorize",
    tokenUrl: "https://api.gumroad.com/oauth/token",
    scopes: ["view_sales", "edit_products", "edit_emails", "view_profile", "refund_sales", "mark_sales_as_shipped"],
  },
  shopify: {
    env: "SHOPIFY",
    // Per-store authorize host; {shop} filled from ?shop= at start time.
    authorizeUrl: "https://{shop}.myshopify.com/admin/oauth/authorize",
    tokenUrl: "https://{shop}.myshopify.com/admin/oauth/access_token",
    scopes: ["read_products", "write_products", "read_orders", "write_orders", "read_customers", "write_customers", "read_inventory", "write_inventory", "read_content", "write_content", "read_themes", "write_themes"],
  },
  // Meta family.
  facebook: meta(["public_profile", "email", "pages_show_list", "pages_read_engagement", "pages_manage_posts", "pages_manage_engagement", "pages_manage_metadata"]), // advanced access/review may be required
  "facebook-graph": meta(["public_profile", "email", "pages_show_list", "pages_read_engagement", "pages_manage_posts"]),
  messenger: meta(["pages_messaging", "pages_show_list", "pages_read_engagement", "pages_manage_metadata"]), // page list + conversations + send
  "meta-business-manager": meta(["business_management"]),
  instagram: {
    env: "INSTAGRAM",
    authorizeUrl: "https://www.instagram.com/oauth/authorize",
    tokenUrl: "https://api.instagram.com/oauth/access_token",
    scopes: ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_messages", "instagram_business_manage_comments", "instagram_business_manage_insights"],
    userinfoUrl: "https://graph.instagram.com/me?fields=username",
    userinfoLabel: (d) => (typeof d.username === "string" ? d.username : undefined),
  },
  threads: {
    env: "THREADS",
    authorizeUrl: "https://threads.net/oauth/authorize",
    tokenUrl: "https://graph.threads.net/oauth/access_token",
    scopes: ["threads_basic", "threads_content_publish", "threads_manage_replies", "threads_read_replies", "threads_manage_insights"],
    userinfoUrl: "https://graph.threads.net/v1.0/me?fields=username",
    userinfoLabel: (d) => (typeof d.username === "string" ? d.username : undefined),
  },
  "instagram-messages": meta(["instagram_manage_messages", "instagram_basic", "pages_show_list"]),
  "threads-messages": {
    env: "THREADS",
    authorizeUrl: "https://threads.net/oauth/authorize",
    tokenUrl: "https://graph.threads.net/oauth/access_token",
    scopes: ["threads_basic", "threads_content_publish", "threads_manage_replies", "threads_read_replies"],
  },
};

/** Where users get an API key/token for api-key connectors. */
export const API_KEY_URLS: Record<string, string> = {
  stripe: "https://dashboard.stripe.com/apikeys",
  github: "https://github.com/settings/tokens",
  vercel: "https://vercel.com/account/tokens",
  supabase: "https://supabase.com/dashboard/account/tokens",
  resend: "https://resend.com/api-keys",
  cloudflare: "https://dash.cloudflare.com/profile/api-tokens",
  deepgram: "https://console.deepgram.com",
  deepseek: "https://platform.deepseek.com/api_keys",
  elevenlabs: "https://elevenlabs.io/app/settings/api-keys",
  groq: "https://console.groq.com/keys",
  "hugging-face": "https://huggingface.co/settings/tokens",
  neon: "https://console.neon.tech/app/settings/api-keys",
  netlify: "https://app.netlify.com/user/applications",
  openrouter: "https://openrouter.ai/settings/keys",
  square: "https://developer.squareup.com/apps",
  tailscale: "https://login.tailscale.com/admin/settings/keys",
  notion: "https://www.notion.so/my-integrations",
  linear: "https://linear.app/settings/api",
  asana: "https://app.asana.com/0/my-apps",
  figma: "https://www.figma.com/settings",
  todoist: "https://todoist.com/app/settings/integrations",
  calendly: "https://calendly.com/integrations/api_webhooks",
  typeform: "https://admin.typeform.com/account#/section/tokens",
  gumroad: "https://app.gumroad.com/settings/advanced",
  hubspot: "https://app.hubspot.com/private-apps",
  atlassian: "https://id.atlassian.com/manage-profile/security/api-tokens",
  slack: "https://api.slack.com/apps",
  dropbox: "https://www.dropbox.com/developers/apps",
  evernote: "https://www.evernote.com/api/DeveloperToken.action",
  wix: "https://manage.wix.com/account/api-keys",
  plaid: "https://dashboard.plaid.com/developers/keys",
  shopify: "https://admin.shopify.com/settings/apps/development",
  canva: "https://www.canva.dev/docs/connect/",
  instagram: "https://developers.facebook.com/apps/",
  threads: "https://developers.facebook.com/apps/",
  facebook: "https://developers.facebook.com/apps/",
  messenger: "https://developers.facebook.com/apps/",
};

export function oauthCreds(id: string): { clientId: string; clientSecret: string } | null {
  const provider = OAUTH_PROVIDERS[id];
  if (!provider || provider.unsupported) return null;
  // Agent-first aliases: teams often seat the social-login names
  // (GOOGLE_CLIENT_ID etc.) or a single META app. Accept those as
  // fallbacks so one seated app lights up connectors too — redirect
  // URIs for BOTH flows must still be registered in that app.
  // NOTE: no META fallback for INSTAGRAM/THREADS — those are separate
  // app id/secrets; borrowing the Facebook app's made oauthReady lie
  // and token exchange fail. Seat INSTAGRAM_OAUTH_* / THREADS_OAUTH_*.
  const prefixes = [provider.env];
  for (const prefix of prefixes) {
    const clientId =
      process.env[`${prefix}_OAUTH_CLIENT_ID`]?.trim() ||
      process.env[`${prefix}_CLIENT_ID`]?.trim();
    const clientSecret =
      process.env[`${prefix}_OAUTH_CLIENT_SECRET`]?.trim() ||
      process.env[`${prefix}_CLIENT_SECRET`]?.trim();
    if (clientId && clientSecret) return { clientId, clientSecret };
  }
  return null;
}

export function oauthReady(id: string): boolean {
  return Boolean(OAUTH_PROVIDERS[id] && oauthCreds(id));
}

export function oauthSetupEnv(id: string): string[] {
  const provider = OAUTH_PROVIDERS[id];
  return provider
    ? [`${provider.env}_OAUTH_CLIENT_ID`, `${provider.env}_OAUTH_CLIENT_SECRET`]
    : [];
}
