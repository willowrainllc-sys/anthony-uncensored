import "server-only";
import { getConnectorCredential, readVault, envConnected } from "./connectors-vault";
import { OAUTH_PROVIDERS } from "./connectors-oauth";

/**
 * Connector tool registry — the agent-action layer, Muse-style.
 * Each connected connector exposes named tools the chat agent can call.
 * Read tools run immediately; write tools require explicit user approval
 * (POST /api/connectors/tools with approved:true, or chat approval reply).
 * Tokens come only from the encrypted vault / deployment env, never chat.
 */

export interface ToolParam {
  name: string;
  type: "string" | "number" | "boolean";
  required?: boolean;
  description: string;
}

export interface ConnectorTool {
  /** e.g. "github.list_repos" */
  id: string;
  connectorId: string;
  name: string;
  description: string;
  params: ToolParam[];
  /** write tools never run without explicit approval */
  write?: boolean;
  /** intent phrases the chat router matches, lowercase substrings */
  intents: string[];
  run: (token: string, args: Record<string, unknown>, kind?: "api-key" | "oauth", meta?: Record<string, string>) => Promise<unknown>;
}

async function http(
  url: string,
  token: string,
  init: RequestInit = {},
  auth: "bearer" | "token" | "xi" | "raw" | "figma" | "shopify" | "none" = "bearer",
): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (auth === "bearer") headers.Authorization = `Bearer ${token}`;
  if (auth === "token") headers.Authorization = `Token ${token}`;
  if (auth === "xi") headers["xi-api-key"] = token;
  if (auth === "raw") headers.Authorization = token; // Linear PATs are raw, OAuth is Bearer
  if (auth === "figma") headers["X-Figma-Token"] = token; // Figma PATs; OAuth uses Bearer
  if (auth === "shopify") headers["X-Shopify-Access-Token"] = token;
  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  // Slack-style APIs return HTTP 200 with { ok: false, error: "…" }.
  if (
    data &&
    typeof data === "object" &&
    (data as Record<string, unknown>).ok === false
  ) {
    throw new Error(
      `Provider returned ok:false: ${JSON.stringify(data).slice(0, 200)}`,
    );
  }
  if (!res.ok) {
    throw new Error(
      `Provider returned ${res.status}: ${JSON.stringify(data).slice(0, 200)}`,
    );
  }
  return data;
}
const q = (args: Record<string, unknown>, key: string, fallback = "") =>
  encodeURIComponent(String(args[key] ?? fallback));
const str = (args: Record<string, unknown>, key: string) =>
  String(args[key] ?? "").trim();
/** Path-segment ids from args must not traverse to another API endpoint. */
const seg = (args: Record<string, unknown>, key: string) => {
  const value = str(args, key);
  if (!/^[\w.-]+$/.test(value)) throw new Error(`${key} looks invalid.`);
  return value;
};
/** Shopify shop host from grant meta, args, or a pasted "shop:token". */
function shopifyTarget(token: string, args: Record<string, unknown>, meta?: Record<string, string>) {
  let shop = (meta?.shop || str(args, "shop")).toLowerCase().trim()
    .replace(/^https?:\/\//, "").split("/")[0].replace(/\.myshopify\.com$/, "");
  let accessToken = token;
  if (!shop && token.includes(":")) {
    const [maybeShop, ...rest] = token.split(":");
    shop = maybeShop.toLowerCase().replace(/\.myshopify\.com$/, "");
    accessToken = rest.join(":");
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(shop) || !accessToken) {
    throw new Error("Shopify grant has no shop host — reconnect Shopify (enter your shop name) or paste shop:access-token.");
  }
  return { shop, accessToken };
}

export const CONNECTOR_TOOLS: ConnectorTool[] = [
  // GitHub
  {
    id: "github.list_repos", connectorId: "github", name: "List repositories",
    description: "List the connected GitHub account's repositories.",
    params: [], intents: ["list my github repos", "my github repositories", "github repos"],
    run: async (t) => {
      const d = (await http("https://api.github.com/user/repos?per_page=30&sort=updated", t)) as Array<Record<string, unknown>>;
      return d.map((r) => ({ name: r.full_name, private: r.private, url: r.html_url, updated: r.updated_at }));
    },
  },
  {
    id: "github.search_code", connectorId: "github", name: "Search code",
    description: "Search code across GitHub.",
    params: [{ name: "query", type: "string", required: true, description: "Search query" }],
    intents: ["search github code", "github code search"],
    run: async (t, a) => {
      const d = (await http(`https://api.github.com/search/code?q=${q(a, "query")}&per_page=10`, t)) as { items?: Array<Record<string, unknown>> };
      return (d.items ?? []).map((i) => ({ name: i.name, path: i.path, url: i.html_url }));
    },
  },
  {
    id: "github.create_issue", connectorId: "github", name: "Create issue",
    description: "Create a GitHub issue. Write — needs approval.",
    params: [
      { name: "repo", type: "string", required: true, description: "owner/repo" },
      { name: "title", type: "string", required: true, description: "Issue title" },
      { name: "body", type: "string", description: "Issue body" },
    ],
    write: true, intents: ["create a github issue", "open a github issue"],
    run: (t, a) => {
      // Repo goes into the URL path: reject anything but owner/repo so
      // args cannot traverse to a different GitHub API endpoint.
      if (!/^[\w.-]+\/[\w.-]+$/.test(str(a, "repo"))) {
        throw new Error("repo must look like owner/repo.");
      }
      return http(`https://api.github.com/repos/${str(a, "repo")}/issues`, t, {
      method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: str(a, "title"), body: str(a, "body") }),
      });
    },
  },
  // Google
  {
    id: "gmail.search", connectorId: "gmail", name: "Search mail",
    description: "Search Gmail messages.",
    params: [{ name: "query", type: "string", required: true, description: "Gmail search query" }],
    intents: ["search my gmail", "search my email", "find in my inbox"],
    run: async (t, a) => {
      const d = (await http(`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${q(a, "query")}&maxResults=10`, t)) as { messages?: Array<{ id: string }> };
      return { count: d.messages?.length ?? 0, ids: (d.messages ?? []).map((m) => m.id) };
    },
  },
  {
    id: "google-calendar.list_events", connectorId: "google-calendar", name: "List events",
    description: "List upcoming Google Calendar events.",
    params: [], intents: ["my calendar", "upcoming events", "what's on my calendar"],
    run: async (t) => {
      const now = new Date().toISOString();
      const d = (await http(`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(now)}&maxResults=10&singleEvents=true&orderBy=startTime`, t)) as { items?: Array<Record<string, unknown>> };
      return (d.items ?? []).map((e) => ({ summary: e.summary, start: e.start, end: e.end }));
    },
  },
  {
    id: "google-drive.search", connectorId: "google-drive", name: "Search Drive",
    description: "Search Google Drive files by name.",
    params: [{ name: "query", type: "string", required: true, description: "File name search" }],
    intents: ["search my drive", "find in google drive"],
    run: async (t, a) => {
      const d = (await http(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`name contains '${str(a, "query").replace(/'/g, "")}'`)}&pageSize=10&fields=files(id,name,mimeType,modifiedTime)`, t)) as { files?: unknown[] };
      return d.files ?? [];
    },
  },
  // Notion
  {
    id: "notion.search", connectorId: "notion", name: "Search Notion",
    description: "Search pages and databases in the connected Notion workspace.",
    params: [{ name: "query", type: "string", description: "Search text (empty = recent)" }],
    intents: ["search notion", "find in notion", "my notion pages"],
    run: async (t, a) => {
      const d = (await http("https://api.notion.com/v1/search", t, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Notion-Version": "2022-06-28" },
        body: JSON.stringify({ query: str(a, "query"), page_size: 10 }),
      })) as { results?: Array<Record<string, unknown>> };
      return (d.results ?? []).map((r) => ({ id: r.id, object: r.object, url: r.url, last_edited: r.last_edited_time }));
    },
  },
  {
    id: "notion.create_page", connectorId: "notion", name: "Create page",
    description: "Create a Notion page under a parent page. Write — needs approval.",
    params: [
      { name: "parentId", type: "string", required: true, description: "Parent page id" },
      { name: "title", type: "string", required: true, description: "Page title" },
    ],
    write: true, intents: ["create a notion page", "add a notion page"],
    run: (t, a) => http("https://api.notion.com/v1/pages", t, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Notion-Version": "2022-06-28" },
      body: JSON.stringify({
        parent: { page_id: str(a, "parentId") },
        properties: { title: { title: [{ text: { content: str(a, "title") } }] } },
      }),
    }),
  },
  // Slack
  {
    id: "slack.list_channels", connectorId: "slack", name: "List channels",
    description: "List Slack channels in the connected workspace.",
    params: [], intents: ["my slack channels", "list slack channels"],
    run: async (t) => {
      const d = (await http("https://slack.com/api/conversations.list?limit=50&types=public_channel,private_channel", t)) as { channels?: Array<Record<string, unknown>> };
      return (d.channels ?? []).map((c) => ({ id: c.id, name: c.name, private: c.is_private }));
    },
  },
  {
    id: "slack.post_message", connectorId: "slack", name: "Post message",
    description: "Post a Slack message. Write — needs approval.",
    params: [
      { name: "channel", type: "string", required: true, description: "Channel id" },
      { name: "text", type: "string", required: true, description: "Message text" },
    ],
    write: true, intents: ["post to slack", "send a slack message"],
    run: (t, a) => http("https://slack.com/api/chat.postMessage", t, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: str(a, "channel"), text: str(a, "text") }),
    }),
  },
  // Business / dev api-key tools
  {
    id: "stripe.balance", connectorId: "stripe", name: "Balance",
    description: "Read Stripe account balance.",
    params: [], intents: ["stripe balance", "my stripe balance"],
    run: (t) => http("https://api.stripe.com/v1/balance", t),
  },
  {
    id: "stripe.list_customers", connectorId: "stripe", name: "List customers",
    description: "List recent Stripe customers.",
    params: [], intents: ["stripe customers", "list customers"],
    run: async (t) => {
      const d = (await http("https://api.stripe.com/v1/customers?limit=10", t)) as { data?: Array<Record<string, unknown>> };
      return (d.data ?? []).map((c) => ({ id: c.id, email: c.email, name: c.name }));
    },
  },
  {
    id: "vercel.list_projects", connectorId: "vercel", name: "List projects",
    description: "List Vercel projects.",
    params: [], intents: ["my vercel projects", "list vercel projects"],
    run: async (t) => {
      const d = (await http("https://api.vercel.com/v9/projects?limit=20", t)) as { projects?: Array<Record<string, unknown>> };
      return (d.projects ?? []).map((p) => ({ name: p.name, framework: p.framework, updated: p.updatedAt }));
    },
  },
  {
    id: "supabase.list_projects", connectorId: "supabase", name: "List projects",
    description: "List Supabase projects (management API).",
    params: [], intents: ["my supabase projects", "list supabase projects"],
    run: async (t) => {
      const d = (await http("https://api.supabase.com/v1/projects", t)) as Array<Record<string, unknown>>;
      return (Array.isArray(d) ? d : []).map((p) => ({ name: p.name, ref: p.id, region: p.region, status: p.status }));
    },
  },
  {
    id: "linear.list_issues", connectorId: "linear", name: "List issues",
    description: "List recent Linear issues.",
    params: [], intents: ["my linear issues", "linear issues"],
    run: async (t, _a, kind) => {
      const d = (await http("https://api.linear.app/graphql", t, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "{ issues(first:10, orderBy:updatedAt){ nodes{ identifier title state{ name } } } }" }),
      }, kind === "oauth" ? "bearer" : "raw")) as { data?: { issues?: { nodes?: unknown[] } }; errors?: { message?: string }[] };
      if (d.errors?.length) throw new Error(`Linear: ${d.errors[0]?.message ?? "GraphQL error"}`);
      return d.data?.issues?.nodes ?? [];
    },
  },
  {
    id: "dropbox.list_files", connectorId: "dropbox", name: "List files",
    description: "List Dropbox root folder.",
    params: [], intents: ["my dropbox files", "list dropbox"],
    run: (t) => http("https://api.dropboxapi.com/2/files/list_folder", t, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "", limit: 20 }),
    }),
  },
  {
    id: "hugging-face.whoami", connectorId: "hugging-face", name: "Who am I",
    description: "Hugging Face account for the connected token.",
    params: [], intents: ["hugging face account", "hf whoami"],
    run: (t) => http("https://huggingface.co/api/whoami-v2", t),
  },
  {
    id: "square.list_locations", connectorId: "square", name: "List locations",
    description: "List Square locations.",
    params: [], intents: ["square locations", "my square locations"],
    run: (t) => http("https://connect.squareup.com/v2/locations", t),
  },
  {
    id: "cloudflare.verify_token", connectorId: "cloudflare", name: "Verify token",
    description: "Verify the connected Cloudflare API token.",
    params: [], intents: ["cloudflare token status"],
    run: (t) => http("https://api.cloudflare.com/client/v4/user/tokens/verify", t),
  },
  {
    id: "neon.list_projects", connectorId: "neon", name: "List projects",
    description: "List Neon projects.",
    params: [], intents: ["my neon projects"],
    run: (t) => http("https://console.neon.tech/api/v2/projects", t),
  },
  {
    id: "netlify.list_sites", connectorId: "netlify", name: "List sites",
    description: "List Netlify sites.",
    params: [], intents: ["my netlify sites"],
    run: async (t) => {
      const d = (await http("https://api.netlify.com/api/v1/sites", t)) as Array<Record<string, unknown>>;
      return (Array.isArray(d) ? d : []).map((s) => ({ name: s.name, url: s.url }));
    },
  },
  // Google Docs / Sheets (read)
  {
    id: "google-docs.search", connectorId: "google-docs", name: "Search Docs",
    description: "Search Google Docs by name (Drive index, Docs mime type).",
    params: [{ name: "query", type: "string", required: true, description: "Doc name search" }],
    intents: ["search my docs", "find in google docs", "search google docs"],
    run: async (t, a) => {
      const name = str(a, "query").replace(/'/g, "");
      const d = (await http(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`mimeType='application/vnd.google-apps.document' and name contains '${name}'`)}&pageSize=10&fields=files(id,name,modifiedTime,webViewLink)`, t)) as { files?: unknown[] };
      return d.files ?? [];
    },
  },
  {
    id: "google-docs.get", connectorId: "google-docs", name: "Get doc",
    description: "Read a Google Doc's title and plain-text body by document id.",
    params: [{ name: "documentId", type: "string", required: true, description: "Google Docs document id" }],
    intents: ["read my google doc", "get google doc"],
    run: async (t, a) => {
      const d = (await http(`https://docs.googleapis.com/v1/documents/${seg(a, "documentId")}`, t)) as { title?: string; body?: { content?: Array<{ paragraph?: { elements?: Array<{ textRun?: { content?: string } }> } }> } };
      const text = (d.body?.content ?? []).map((c) => (c.paragraph?.elements ?? []).map((e) => e.textRun?.content ?? "").join("")).join("");
      return { title: d.title ?? null, text: text.slice(0, 20000) };
    },
  },
  {
    id: "google-sheets.get", connectorId: "google-sheets", name: "Read sheet",
    description: "Read Google Sheets values by spreadsheet id and optional A1 range.",
    params: [
      { name: "spreadsheetId", type: "string", required: true, description: "Spreadsheet id" },
      { name: "range", type: "string", description: "A1 range, e.g. Sheet1!A1:D20 (default A1:Z50)" },
    ],
    intents: ["read my google sheet", "google sheets values", "read spreadsheet"],
    run: async (t, a) => {
      const range = str(a, "range") || "A1:Z50";
      const d = (await http(`https://sheets.googleapis.com/v4/spreadsheets/${seg(a, "spreadsheetId")}/values/${encodeURIComponent(range)}`, t)) as { range?: string; values?: unknown[][] };
      return { range: d.range ?? range, values: (d.values ?? []).slice(0, 100) };
    },
  },
  {
    id: "google-sheets.search", connectorId: "google-sheets", name: "Search Sheets",
    description: "Search Google Sheets by name (Drive index, Sheets mime type).",
    params: [{ name: "query", type: "string", required: true, description: "Sheet name search" }],
    intents: ["search my sheets", "find in google sheets"],
    run: async (t, a) => {
      const name = str(a, "query").replace(/'/g, "");
      const d = (await http(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`mimeType='application/vnd.google-apps.spreadsheet' and name contains '${name}'`)}&pageSize=10&fields=files(id,name,modifiedTime,webViewLink)`, t)) as { files?: unknown[] };
      return d.files ?? [];
    },
  },
  // Outlook (Microsoft Graph, read)
  {
    id: "outlook.list_messages", connectorId: "outlook", name: "List mail",
    description: "List recent Outlook messages (subject, sender, received).",
    params: [{ name: "query", type: "string", description: "Optional search text" }],
    intents: ["my outlook mail", "search outlook", "outlook inbox"],
    run: async (t, a) => {
      const search = str(a, "query") ? `&$search=${encodeURIComponent(`"${str(a, "query").replace(/"/g, "")}"`)}` : "";
      const d = (await http(`https://graph.microsoft.com/v1.0/me/messages?$top=10&$select=subject,from,receivedDateTime,isRead${search}`, t)) as { value?: Array<Record<string, unknown>> };
      return (d.value ?? []).map((m) => ({ subject: m.subject, from: (m.from as { emailAddress?: { address?: string } } | undefined)?.emailAddress?.address, received: m.receivedDateTime, isRead: m.isRead }));
    },
  },
  {
    id: "outlook-calendar.list_events", connectorId: "outlook-calendar", name: "List Outlook events",
    description: "List upcoming Outlook Calendar events.",
    params: [], intents: ["my outlook calendar", "outlook events"],
    run: async (t) => {
      const now = new Date().toISOString();
      const end = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
      const d = (await http(`https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(now)}&endDateTime=${encodeURIComponent(end)}&$top=10&$select=subject,start,end,location`, t)) as { value?: Array<Record<string, unknown>> };
      return (d.value ?? []).map((e) => ({ subject: e.subject, start: e.start, end: e.end, location: (e.location as { displayName?: string } | undefined)?.displayName }));
    },
  },
  // Meta family (read; page tokens come from /me/accounts, never stored)
  {
    id: "instagram.me", connectorId: "instagram", name: "Instagram profile",
    description: "Connected Instagram account profile.",
    params: [], intents: ["my instagram profile", "instagram account"],
    run: (t) => http("https://graph.instagram.com/me?fields=id,username,account_type,media_count", t),
  },
  {
    id: "instagram.media", connectorId: "instagram", name: "Instagram media",
    description: "Recent Instagram media for the connected account.",
    params: [], intents: ["my instagram posts", "instagram media"],
    run: async (t) => {
      const d = (await http("https://graph.instagram.com/me/media?fields=id,caption,media_type,permalink,timestamp&limit=10", t)) as { data?: unknown[] };
      return d.data ?? [];
    },
  },
  {
    id: "facebook.me", connectorId: "facebook", name: "Facebook profile",
    description: "Connected Facebook profile.",
    params: [], intents: ["my facebook profile", "facebook account"],
    run: (t) => http("https://graph.facebook.com/v21.0/me?fields=id,name,email", t),
  },
  {
    id: "facebook.pages", connectorId: "facebook", name: "Facebook Pages",
    description: "Facebook Pages the connected account manages (needs pages_show_list).",
    params: [], intents: ["my facebook pages", "list facebook pages"],
    run: async (t) => {
      const d = (await http("https://graph.facebook.com/v21.0/me/accounts?fields=id,name,category&limit=25", t)) as { data?: unknown[] };
      return d.data ?? [];
    },
  },
  {
    id: "messenger.pages", connectorId: "messenger", name: "Messenger Pages",
    description: "Pages available for Messenger reads (needs pages_show_list).",
    params: [], intents: ["my messenger pages", "messenger pages"],
    run: async (t) => {
      const d = (await http("https://graph.facebook.com/v21.0/me/accounts?fields=id,name,category&limit=25", t)) as { data?: unknown[] };
      return d.data ?? [];
    },
  },
  {
    id: "messenger.conversations", connectorId: "messenger", name: "Messenger conversations",
    description: "Recent Messenger conversations for a Page (read only; page token fetched per call, never stored).",
    params: [{ name: "pageId", type: "string", required: true, description: "Facebook Page id (from messenger.pages)" }],
    intents: ["messenger conversations", "my messenger inbox"],
    run: async (t, a) => {
      const pageId = seg(a, "pageId");
      const accounts = (await http("https://graph.facebook.com/v21.0/me/accounts?fields=id,access_token&limit=100", t)) as { data?: Array<{ id?: string; access_token?: string }> };
      const page = (accounts.data ?? []).find((p) => p.id === pageId);
      if (!page?.access_token) throw new Error("That Page is not in the connected account's Pages (grant pages_show_list/pages_messaging and reconnect).");
      const d = (await http(`https://graph.facebook.com/v21.0/${pageId}/conversations?fields=id,updated_time,participants&limit=10`, page.access_token)) as { data?: unknown[] };
      return d.data ?? [];
    },
  },
  {
    id: "threads.me", connectorId: "threads", name: "Threads profile",
    description: "Connected Threads profile.",
    params: [], intents: ["my threads profile", "threads account"],
    run: (t) => http("https://graph.threads.net/v1.0/me?fields=id,username,threads_profile_picture_url", t),
  },
  {
    id: "threads.posts", connectorId: "threads", name: "Threads posts",
    description: "Recent Threads posts for the connected account.",
    params: [], intents: ["my threads posts", "threads posts"],
    run: async (t) => {
      const d = (await http("https://graph.threads.net/v1.0/me/threads?fields=id,text,permalink,timestamp&limit=10", t)) as { data?: unknown[] };
      return d.data ?? [];
    },
  },
  // Creative (read)
  {
    id: "canva.designs", connectorId: "canva", name: "List Canva designs",
    description: "List Canva designs for the connected account.",
    params: [{ name: "query", type: "string", description: "Optional title search" }],
    intents: ["my canva designs", "list canva designs"],
    run: async (t, a) => {
      const query = str(a, "query") ? `&query=${q(a, "query")}` : "";
      const d = (await http(`https://api.canva.com/rest/v1/designs?limit=20${query}`, t)) as { items?: Array<Record<string, unknown>> };
      return (d.items ?? []).map((i) => ({ id: i.id, title: i.title, updated: i.updated_at }));
    },
  },
  {
    id: "figma.me", connectorId: "figma", name: "Figma profile",
    description: "Connected Figma account (OAuth Bearer or PAT via X-Figma-Token).",
    params: [], intents: ["my figma account", "figma profile"],
    run: (t, _a, kind) => http("https://api.figma.com/v1/me", t, {}, kind === "oauth" ? "bearer" : "figma"),
  },
  {
    id: "figma.file", connectorId: "figma", name: "Read Figma file",
    description: "Read a Figma file's name and top-level pages by file key.",
    params: [{ name: "fileKey", type: "string", required: true, description: "Figma file key from the file URL" }],
    intents: ["read figma file", "figma file"],
    run: async (t, a, kind) => {
      const d = (await http(`https://api.figma.com/v1/files/${seg(a, "fileKey")}?depth=1`, t, {}, kind === "oauth" ? "bearer" : "figma")) as { name?: string; lastModified?: string; document?: { children?: Array<{ id?: string; name?: string; type?: string }> } };
      return { name: d.name ?? null, lastModified: d.lastModified ?? null, pages: (d.document?.children ?? []).map((c) => ({ id: c.id, name: c.name, type: c.type })) };
    },
  },
  // Commerce (read)
  {
    id: "shopify.products", connectorId: "shopify", name: "List Shopify products",
    description: "List products from the connected Shopify store (read_products).",
    params: [{ name: "shop", type: "string", description: "Shop name if not stored with the grant" }],
    intents: ["my shopify products", "shopify products"],
    run: async (t, a, _kind, meta) => {
      const { shop, accessToken } = shopifyTarget(t, a, meta);
      const d = (await http(`https://${shop}.myshopify.com/admin/api/2025-01/products.json?limit=20&fields=id,title,status,handle`, accessToken, {}, "shopify")) as { products?: unknown[] };
      return d.products ?? [];
    },
  },
  {
    id: "shopify.orders", connectorId: "shopify", name: "List Shopify orders",
    description: "List recent orders from the connected Shopify store (read_orders).",
    params: [{ name: "shop", type: "string", description: "Shop name if not stored with the grant" }],
    intents: ["my shopify orders", "shopify orders"],
    run: async (t, a, _kind, meta) => {
      const { shop, accessToken } = shopifyTarget(t, a, meta);
      const d = (await http(`https://${shop}.myshopify.com/admin/api/2025-01/orders.json?limit=20&status=any&fields=id,name,total_price,currency,created_at,financial_status`, accessToken, {}, "shopify")) as { orders?: unknown[] };
      return d.orders ?? [];
    },
  },
  {
    id: "wix.sites", connectorId: "wix", name: "List Wix sites",
    description: "List Wix sites for the pasted API key (paste as accountId:apiKey, or pass accountId).",
    params: [{ name: "accountId", type: "string", description: "Wix account id if not in the pasted key" }],
    intents: ["my wix sites", "list wix sites"],
    run: async (t, a) => {
      let accountId = str(a, "accountId");
      let apiKey = t;
      if (!accountId && t.includes(":")) {
        const [maybeAccount, ...rest] = t.split(":");
        accountId = maybeAccount.trim();
        apiKey = rest.join(":");
      }
      if (!accountId || !apiKey) {
        throw new Error("Wix needs accountId:apiKey — reconnect Wix pasting accountId:apiKey, or pass accountId.");
      }
      const d = (await http("https://www.wixapis.com/site-list/v2/sites/query", apiKey, {
        method: "POST",
        headers: { "Content-Type": "application/json", "wix-account-id": accountId },
        body: JSON.stringify({ query: { paging: { limit: 20 } } }),
      }, "raw")) as { sites?: Array<Record<string, unknown>> };
      return (d.sites ?? []).map((s) => ({ id: s.id, name: s.displayName ?? s.name, url: s.viewUrl ?? s.url }));
    },
  },
  {
    id: "plaid.balances", connectorId: "plaid", name: "Plaid balances",
    description: "Account balances for a pasted Plaid access_token. Needs PLAID_CLIENT_ID/PLAID_SECRET/PLAID_ENV seated; no fake balances.",
    params: [], intents: ["plaid balances", "my bank balances"],
    run: async (t) => {
      const clientId = process.env.PLAID_CLIENT_ID?.trim();
      const secret = process.env.PLAID_SECRET?.trim();
      const env = (process.env.PLAID_ENV?.trim() || "sandbox").toLowerCase();
      if (!clientId || !secret) {
        throw new Error("Plaid is needs-setup: seat PLAID_CLIENT_ID, PLAID_SECRET and PLAID_ENV in both Vercel projects first (see /api/connectors/setup).");
      }
      if (!["sandbox", "development", "production"].includes(env)) {
        throw new Error("PLAID_ENV must be sandbox, development or production.");
      }
      const d = (await http(`https://${env}.plaid.com/accounts/balance/get`, t, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: clientId, secret, access_token: t }),
      }, "none")) as { accounts?: Array<Record<string, unknown>> };
      return (d.accounts ?? []).map((acct) => ({
        name: acct.name, type: acct.type, subtype: acct.subtype,
        balances: acct.balances,
      }));
    },
  },
  {
    id: "atlassian.resources", connectorId: "atlassian", name: "Atlassian sites",
    description: "Atlassian cloud sites (cloudId) the grant can reach.",
    params: [], intents: ["my atlassian sites", "atlassian cloud"],
    run: async (t, _a, _kind, meta) => {
      const d = (await http("https://api.atlassian.com/oauth/token/accessible-resources", t)) as Array<Record<string, unknown>>;
      return { storedCloudId: meta?.cloudId ?? null, sites: (Array.isArray(d) ? d : []).map((r) => ({ cloudId: r.id, name: r.name, url: r.url, scopes: r.scopes })) };
    },
  },
];

export interface ToolStatus {
  id: string;
  connectorId: string;
  name: string;
  description: string;
  params: ToolParam[];
  write: boolean;
  connected: boolean;
  mcpUrl: string | null;
  blockedReason: string | null;
}

export async function listToolStatuses(allowEnvToken = false, ownerKey?: string): Promise<ToolStatus[]> {
  const vault = await readVault(ownerKey);
  return CONNECTOR_TOOLS.map((tool) => {
    // Env tokens are the owner's deployment credentials — only admins
    // may run tools on them, never every signed-in user.
    const connected = Boolean(vault[tool.connectorId]) || (allowEnvToken && envConnected(tool.connectorId));
    return {
      id: tool.id,
      connectorId: tool.connectorId,
      name: tool.name,
      description: tool.description,
      params: tool.params,
      write: Boolean(tool.write),
      connected,
      mcpUrl: OAUTH_PROVIDERS[tool.connectorId]?.mcpUrl ?? null,
      blockedReason: connected
        ? null
        : `Connect ${tool.connectorId} first (Connectors page).`,
    };
  });
}

export async function executeTool(
  toolId: string,
  args: Record<string, unknown>,
  opts: { approved?: boolean; allowEnvToken?: boolean; ownerKey?: string } = {},
): Promise<{ ok: boolean; result?: unknown; error?: string; needsApproval?: boolean }> {
  const tool = CONNECTOR_TOOLS.find((t) => t.id === toolId);
  if (!tool) return { ok: false, error: `Unknown tool ${toolId}.` };
  for (const param of tool.params) {
    if (param.required && !String(args[param.name] ?? "").trim()) {
      return { ok: false, error: `Missing required parameter: ${param.name}.` };
    }
  }
  if (tool.write && !opts.approved) {
    return {
      ok: false,
      needsApproval: true,
      error: `${tool.id} is a write action and needs your approval first.`,
    };
  }
  const credential = await getConnectorCredential(tool.connectorId, opts.ownerKey);
  const envToken = credential || !opts.allowEnvToken ? null : envTokenFor(tool.connectorId);
  const effective = credential?.token ?? envToken;
  if (!effective) {
    return { ok: false, error: `${tool.connectorId} is not connected (or its grant expired — reconnect it on the Connectors page).` };
  }
  try {
    const result = await tool.run(effective, args, credential?.kind ?? "api-key", credential?.meta);
    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Tool failed." };
  }
}

function envTokenFor(connectorId: string): string | null {
  const names: Record<string, string[]> = {
    stripe: ["STRIPE_SECRET_KEY"],
    "hugging-face": ["HUGGINGFACE_API_KEY", "HF_TOKEN"],
    vercel: ["VERCEL_TOKEN"],
    github: ["GITHUB_TOKEN"],
    supabase: ["SUPABASE_ACCESS_TOKEN"],
    square: ["SQUARE_ACCESS_TOKEN"],
  };
  for (const name of names[connectorId] ?? []) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
}

/**
 * Chat intent router: match a user message to a connected read tool, or
 * an explicit `/tool <id> {json}` command. Write tools return an
 * approval request instead of running.
 */
export async function routeToolIntent(message: string): Promise<{
  tool: ConnectorTool;
  args: Record<string, unknown>;
} | null> {
  const explicit = message.trim().match(/^\/tool\s+([\w.-]+)\s*(\{[\s\S]*\})?$/);
  if (explicit) {
    const tool = CONNECTOR_TOOLS.find((t) => t.id === explicit[1]);
    if (!tool) return null;
    let args: Record<string, unknown> = {};
    if (explicit[2]) {
      try { args = JSON.parse(explicit[2]) as Record<string, unknown>; } catch { args = {}; }
    }
    return { tool, args };
  }
  const lower = message.toLowerCase();
  for (const tool of CONNECTOR_TOOLS) {
    if (!tool.intents.some((phrase) => lower.includes(phrase))) continue;
    const args: Record<string, unknown> = {};
    // Pull a trailing quoted or "for/about X" fragment as the query arg.
    const quoted = message.match(/"([^"]+)"/)?.[1];
    const tail = message.match(/\b(?:for|about|matching)\s+(.+)$/i)?.[1]?.trim();
    if (tool.params.some((p) => p.name === "query")) {
      args.query = quoted ?? tail ?? "";
    }
    return { tool, args };
  }
  return null;
}
