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
  run: (token: string, args: Record<string, unknown>, kind?: "api-key" | "oauth") => Promise<unknown>;
}

async function http(
  url: string,
  token: string,
  init: RequestInit = {},
  auth: "bearer" | "token" | "xi" | "raw" = "bearer",
): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (auth === "bearer") headers.Authorization = `Bearer ${token}`;
  if (auth === "token") headers.Authorization = `Token ${token}`;
  if (auth === "xi") headers["xi-api-key"] = token;
  if (auth === "raw") headers.Authorization = token; // Linear PATs are raw, OAuth is Bearer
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
    const result = await tool.run(effective, args, credential?.kind ?? "api-key");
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
