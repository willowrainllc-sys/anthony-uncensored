/**
 * MCP server catalogue for the hamburger MCP panel.
 * Scope "Global" = available to the agent in every chat (per-user toggle).
 * Remote servers speak Streamable HTTP JSON-RPC. Playwright ships as a
 * built-in browser (browser-tools.ts) because @playwright/mcp is local
 * stdio and cannot run in a Vercel function — the old stdio row was a
 * dead toggle. A hosted Playwright MCP endpoint in Settings overrides it.
 */
export type McpTransport = "http" | "stdio" | "builtin";

export interface McpServerDef {
  id: string;
  label: string;
  blurb: string;
  /** Remote Streamable-HTTP MCP endpoint, "builtin://browser", or null. */
  url: string | null;
  transport: McpTransport;
  defaultEnabled: boolean;
  keyHint?: string;
  toolsHint: string;
}

export const MCP_SCOPE = "Global" as const;

export const MCP_SERVERS: readonly McpServerDef[] = [
  {
    id: "playwright", label: "Playwright", defaultEnabled: true, transport: "builtin", url: "builtin://browser",
    blurb: "Built-in browser — navigate, snapshot, click links, fill search forms. On = agent tools live, no setup.",
    toolsHint: "browser_navigate, browser_snapshot, browser_click, browser_type (GET forms). Click/type ask for approval. No JS/screenshot/logged-in session in the built-in — that is the Remote extension (PLAYWRIGHT_BRIDGE=extension) or a hosted Playwright MCP endpoint in Settings, which overrides the built-in.",
    keyHint: "No key needed. Optional: paste a hosted Playwright MCP endpoint (https://…/mcp) in Settings to use real Chromium — e.g. the companion bridge (companion/playwright-mcp-bridge.mjs) behind a tunnel, with its token as the API key here.",
  },
  {
    id: "obscura", label: "Obscura (AI browser)", defaultEnabled: false, transport: "http", url: null,
    blurb: "Obscura headless AI browser (38 tools: navigate, snapshot, markdown, links, forms, tabs, screenshot). Authorized/public pages only — stripped build: no stealth, obeys robots.txt.",
    toolsHint: "browser_navigate/snapshot/markdown/links/search run read-only; click/fill/type/evaluate/cookies/storage ask for approval. Obscura is a local binary and cannot run inside Vercel — run the companion bridge on your computer or a team tower, tunnel it, and paste the https endpoint in Settings.",
    keyHint: "Run public/companion/obscura-mcp-bridge.mjs (spawns obscura --obey-robots mcp --http on loopback, never --stealth), tunnel ONLY the bridge, then paste https://<tunnel>/mcp here and the bridge token as the API key. Flip Obscura on and hit Test.",
  },
  {
    id: "kaggle", label: "Kaggle", defaultEnabled: true, transport: "http", url: "https://www.kaggle.com/mcp",
    blurb: "Datasets, competitions, notebooks and models.",
    toolsHint: "76 tools: search datasets/competitions, leaderboards, download files… Kaggle sends no read-only annotations, so every call asks for approval first.",
    keyHint: "Lists tools keyless (verified 2026-12-22). Add a Kaggle API token as bearer key for account/download/write tools.",
  },
  {
    id: "neon", label: "Neon", defaultEnabled: false, transport: "http", url: "https://mcp.neon.tech/mcp",
    blurb: "Neon Postgres projects, branches and SQL.",
    toolsHint: "list projects, run SQL, create branch…",
    keyHint: "Required: Neon API key as bearer key (keyless initialize returns 401, verified 2026-12-22).",
  },
  {
    id: "context7", label: "Context7", defaultEnabled: true, transport: "http", url: "https://mcp.context7.com/mcp",
    blurb: "Up-to-date library documentation for coding.",
    toolsHint: "resolve-library-id, query-docs (both read-only).",
    keyHint: "Works keyless (verified initialize/tools/list 2026-12-22). Optional Context7 API key for higher limits.",
  },
  {
    id: "rube", label: "Rube", defaultEnabled: false, transport: "http", url: "https://rube.app/mcp",
    blurb: "Composio Rube — hundreds of app tools behind one MCP.",
    toolsHint: "search tools, execute app actions…",
    keyHint: "Rube/Composio API key as bearer key. Keyless initialize timed out twice 2026-12-22 (20s and 45s) — add a key before testing; endpoint may require auth to respond.",
  },
  {
    id: "firecrawl", label: "Firecrawl", defaultEnabled: true, transport: "http", url: "https://mcp.firecrawl.dev/v2/mcp",
    blurb: "Web scraping, crawling and search for the agent.",
    toolsHint: "firecrawl_scrape, firecrawl_search, firecrawl_parse (read-only).",
    keyHint: "Lists tools keyless, but keyless calls hit a daily limit fast (verified 2026-12-22) — add a Firecrawl API key as bearer key, then flip it on.",
  },
  {
    id: "supabase", label: "Supabase", defaultEnabled: false, transport: "http", url: "https://mcp.supabase.com/mcp",
    blurb: "Supabase projects, tables, SQL and edge functions.",
    toolsHint: "list tables, execute SQL, apply migration…",
    keyHint: "Required: Supabase personal access token as bearer key (keyless initialize returns 401, verified 2026-12-22).",
  },
] as const;

export function findMcpServer(id: string): McpServerDef | null {
  return MCP_SERVERS.find((s) => s.id === id) ?? null;
}

export const mcpVaultId = (id: string) => `mcp:${id}`;
export const MCP_CONFIG_COOKIE = "au-mcp-config";

export interface McpCustomServer { id: string; label: string; url: string; blurb?: string }
export interface McpConfig {
  /** id -> enabled override (absent = catalogue default) */
  enabled: Record<string, boolean>;
  /** id -> endpoint override */
  urls: Record<string, string>;
  custom: McpCustomServer[];
}
export const EMPTY_MCP_CONFIG: McpConfig = { enabled: {}, urls: {}, custom: [] };
