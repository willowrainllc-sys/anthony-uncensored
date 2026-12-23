/**
 * Pure MCP client core — no Next.js, no cookies, no vault.
 * mcp-server.ts wires this to per-user config/keys; tests import it
 * directly (node --test, type-stripped) with a fake fetch.
 *
 * Transport: Streamable HTTP JSON-RPC
 * (initialize -> notifications/initialized -> tools/list | tools/call),
 * accepting either a JSON body or an SSE stream of data: lines.
 */

export interface McpTool {
  name: string;
  description?: string;
  /** true only when the server explicitly annotates readOnlyHint. */
  readOnly?: boolean;
  inputSchema?: unknown;
}

export interface JsonRpcMessage {
  jsonrpc?: string;
  id?: number | string | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

/**
 * Obscura (verified 0.2.9, 38 tools) sends no readOnlyHint annotations,
 * so without this map every call would ask for approval. Only tools
 * that cannot change page/account state are listed; click, fill, type,
 * press_key, select_option, fill_form, evaluate, cookie/storage writes
 * and tab create/close stay approval-gated. Stripped/authorized use:
 * the companion bridge never passes --stealth and always --obey-robots.
 */
export const OBSCURA_READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  "browser_navigate", "browser_snapshot", "browser_markdown",
  "browser_links", "browser_interactive_elements", "browser_search",
  "browser_detect_forms", "browser_get_attribute", "browser_count",
  "browser_extract", "browser_tab_list", "browser_network_requests",
  "browser_console_messages", "browser_wait_for", "browser_wait_for_text",
  "browser_screenshot", "browser_pdf",
]);

/** Write approval is fail-closed: anything not explicitly read-only asks. */
export function needsApproval(tool: Pick<McpTool, "readOnly">): boolean {
  return tool.readOnly !== true;
}

/**
 * Parse a Streamable-HTTP response body (JSON or SSE).
 * When expectId is given, the message carrying that id wins — servers may
 * interleave notifications/pings before (or after) the real response,
 * which the old "take the last data: line" parser could mistake for it.
 */
export function parseRpcMessage(
  text: string,
  expectId?: number | string,
): JsonRpcMessage | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const messages: JsonRpcMessage[] = [];
  if (trimmed.startsWith("{")) {
    try {
      messages.push(JSON.parse(trimmed) as JsonRpcMessage);
    } catch {
      return null;
    }
  } else {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      try {
        messages.push(JSON.parse(t.slice(5).trim()) as JsonRpcMessage);
      } catch {
        /* keep scanning */
      }
    }
  }
  if (expectId !== undefined) {
    const match = messages.find((m) => m.id === expectId);
    if (match) return match;
  }
  // Fall back to the last message that actually carries result/error.
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].result !== undefined || messages[i].error !== undefined) {
      return messages[i];
    }
  }
  return messages[messages.length - 1] ?? null;
}

/* ------------------------------------------------------------------ */
/* SSRF guards                                                         */
/* ------------------------------------------------------------------ */

function ipv4Parts(host: string): number[] | null {
  // Dotted quad, plus the single-integer / hex forms URL parsers accept
  // (2130706433, 0x7f000001) which a dotted-quad regex would miss.
  if (/^\d+$/.test(host)) {
    const n = Number(host);
    if (n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  if (/^0x[0-9a-f]+$/i.test(host)) {
    const n = parseInt(host, 16);
    if (n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.some((p) => p > 255) ? null : parts;
}

export function isPrivateHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (
    host === "localhost" || host.endsWith(".localhost") ||
    host.endsWith(".local") || host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  const v4 = ipv4Parts(host);
  if (v4) {
    const [a, b] = v4;
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      a >= 240
    );
  }
  if (host.includes(":")) {
    // IPv6 literal: loopback, unspecified, link-local fe80::/10,
    // unique-local fc00::/7, and IPv4-mapped forms of the above.
    if (host === "::1" || host === "::") return true;
    if (/^fe[89ab]/.test(host)) return true;
    if (/^f[cd]/.test(host)) return true;
    const mapped = host.match(/^::ffff:(.+)$/);
    if (mapped) return isPrivateHost(mapped[1]);
    return false;
  }
  return false;
}

/** MCP endpoints must be public https — a Vercel function fetching a
 *  user-supplied URL is an SSRF surface, so private hosts are refused
 *  even over https, and redirects are re-validated hop by hop. */
export function assertSafeMcpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Endpoint is not a valid URL.");
  }
  if (url.protocol !== "https:") {
    throw new Error(
      "Endpoint must be an https:// MCP URL. For a local Playwright MCP, run the companion bridge and paste its tunnel https URL.",
    );
  }
  if (isPrivateHost(url.hostname)) {
    throw new Error("Endpoint host is private/local and cannot be reached from the server.");
  }
  return url;
}

/** Built-in browser may open public http(s) pages, never private hosts. */
export function assertPublicHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That is not a valid URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http(s) URLs can be opened.");
  }
  if (isPrivateHost(url.hostname)) {
    throw new Error("That host is private/local and cannot be opened by the built-in browser.");
  }
  return url;
}

/* ------------------------------------------------------------------ */
/* Streamable-HTTP MCP client                                          */
/* ------------------------------------------------------------------ */

export type FetchFn = typeof fetch;

export interface McpClientOptions {
  url: string;
  apiKey?: string | null;
  label?: string;
  /** Catalogue id (e.g. "obscura") for known read-only tool maps. */
  serverId?: string;
  fetchFn?: FetchFn;
  timeoutMs?: number;
  protocolVersion?: string;
}

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

export class McpHttpClient {
  readonly url: string;
  private readonly apiKey: string | null;
  private readonly label: string;
  private readonly serverId?: string;
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;
  private readonly requestedProtocol: string;
  private sessionId: string | null = null;
  private protocolVersion: string | null = null;
  private nextId = 1;
  serverInfo: { name?: string; version?: string } | null = null;

  constructor(opts: McpClientOptions) {
    this.url = assertSafeMcpUrl(opts.url).toString();
    this.apiKey = opts.apiKey ?? null;
    this.label = opts.label ?? "MCP server";
    this.serverId = opts.serverId;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.requestedProtocol = opts.protocolVersion ?? "2025-03-26";
  }

  private async post(
    payload: Record<string, unknown>,
    expectId?: number,
  ): Promise<{ status: number; body: JsonRpcMessage | null; raw: string }> {
    let target = this.url;
    for (let hop = 0; hop <= 3; hop++) {
      const res = await this.fetchFn(target, {
        method: "POST",
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
          ...(this.sessionId ? { "Mcp-Session-Id": this.sessionId } : {}),
          ...(this.protocolVersion
            ? { "MCP-Protocol-Version": this.protocolVersion }
            : {}),
        },
        body: JSON.stringify(payload),
      });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        // Re-validate every hop: a public endpoint must not bounce the
        // server (with the user's bearer key) at a private host.
        target = assertSafeMcpUrl(new URL(location, target).toString()).toString();
        continue;
      }
      const sid = res.headers.get("mcp-session-id");
      if (sid) this.sessionId = sid;
      const text = await res.text();
      return { status: res.status, body: parseRpcMessage(text, expectId), raw: text.slice(0, 300) };
    }
    throw new Error(`${this.label}: too many redirects.`);
  }

  private authHint(status: number): string {
    if (status === 401 || status === 403) {
      return this.apiKey
        ? " The saved API key was rejected — check it in the MCP panel Settings."
        : " This server needs an API key — add one in the MCP panel Settings.";
    }
    if (status === 404 || status === 405) {
      return " Check the endpoint URL (it should be the server's /mcp address).";
    }
    return "";
  }

  async initialize(): Promise<void> {
    const id = this.nextId++;
    const res = await this.post(
      {
        jsonrpc: "2.0",
        id,
        method: "initialize",
        params: {
          protocolVersion: this.requestedProtocol,
          capabilities: {},
          clientInfo: { name: "anthony-freechat", version: "1.0.0" },
        },
      },
      id,
    );
    if (res.status >= 400 || res.body?.error || !res.body?.result) {
      const detail = res.body?.error?.message ? `: ${res.body.error.message}` : "";
      throw new Error(
        `${this.label} initialize failed (${res.status})${detail}.${this.authHint(res.status)}`,
      );
    }
    const negotiated = String(res.body.result.protocolVersion ?? "");
    this.protocolVersion = SUPPORTED_PROTOCOLS.includes(negotiated)
      ? negotiated
      : this.requestedProtocol;
    this.serverInfo =
      (res.body.result.serverInfo as { name?: string; version?: string }) ?? null;
    // Best-effort initialized notification (no id; servers 202 it).
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" }).catch(
      () => null,
    );
  }

  private async request(
    method: string,
    params: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    const res = await this.post({ jsonrpc: "2.0", id, method, params }, id);
    if (res.body?.error) {
      throw new Error(
        `${this.label} ${method} failed: ${res.body.error.message || "unknown error"}.${this.authHint(res.status)}`,
      );
    }
    if (res.status >= 400 || !res.body?.result) {
      throw new Error(
        `${this.label} ${method} failed (${res.status}).${this.authHint(res.status)}`,
      );
    }
    return res.body.result;
  }

  async listTools(): Promise<McpTool[]> {
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    // Follow pagination — the old client silently dropped page 2+.
    for (let page = 0; page < 10; page++) {
      const result = await this.request(
        "tools/list",
        cursor ? { cursor } : {},
      );
      const batch = (result.tools ?? []) as Array<Record<string, unknown>>;
      for (const t of batch) {
        const name = String(t.name ?? "");
        if (!name) continue;
        tools.push({
          name,
          description:
            typeof t.description === "string" ? t.description : undefined,
          readOnly:
            (t.annotations as { readOnlyHint?: boolean } | undefined)
              ?.readOnlyHint ??
            (this.serverId === "obscura" && OBSCURA_READ_ONLY_TOOLS.has(name)
              ? true
              : undefined),
          inputSchema: t.inputSchema,
        });
      }
      cursor =
        typeof result.nextCursor === "string" && result.nextCursor
          ? result.nextCursor
          : undefined;
      if (!cursor) break;
    }
    return tools;
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    return this.request("tools/call", { name, arguments: args });
  }
}

/**
 * One session for list + (approval check) + call. The old code opened a
 * fresh initialize session for tools/list and another for tools/call,
 * doubling latency and breaking servers that bind state to a session.
 */
export async function callRemoteMcpTool(
  client: McpHttpClient,
  tool: string,
  args: Record<string, unknown>,
  approved: boolean,
): Promise<{
  ok: boolean;
  needsApproval?: boolean;
  readOnly?: boolean;
  result?: unknown;
  error?: string;
}> {
  try {
    await client.initialize();
    const tools = await client.listTools();
    const def = tools.find((t) => t.name === tool);
    if (!def) {
      return {
        ok: false,
        error: `Tool "${tool}" not found on this server. Available: ${tools
          .map((t) => t.name)
          .slice(0, 20)
          .join(", ")}`,
      };
    }
    if (needsApproval(def) && !approved) {
      return { ok: false, needsApproval: true, readOnly: def.readOnly };
    }
    const result = await client.callTool(tool, args);
    return { ok: true, readOnly: def.readOnly, result };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}

export async function listRemoteMcpTools(
  client: McpHttpClient,
): Promise<McpTool[]> {
  await client.initialize();
  return client.listTools();
}
