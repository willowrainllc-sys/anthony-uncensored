import "server-only";
import { cookies } from "next/headers";
import {
  EMPTY_MCP_CONFIG, MCP_CONFIG_COOKIE, MCP_SERVERS, findMcpServer, mcpVaultId,
  type McpConfig,
} from "./mcp-catalog";
import { getConnectorKey, readVault, removeConnector, saveConnectorKey } from "./connectors-vault";
import { BROWSER_TOOLS, callBrowserTool } from "./browser-tools";

/**
 * MCP state: enable/disable + endpoint overrides + custom servers live in
 * an httpOnly config cookie (Global scope, per user/browser); API keys
 * live in the encrypted connector vault. Tool calls go over Streamable
 * HTTP JSON-RPC (initialize -> notifications/initialized -> tools/list|call).
 */
export async function readMcpConfig(): Promise<McpConfig> {
  const raw = (await cookies()).get(MCP_CONFIG_COOKIE)?.value;
  if (!raw) return structuredClone(EMPTY_MCP_CONFIG);
  try {
    const parsed = JSON.parse(raw) as Partial<McpConfig>;
    return {
      enabled: parsed.enabled ?? {},
      urls: parsed.urls ?? {},
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
    };
  } catch {
    return structuredClone(EMPTY_MCP_CONFIG);
  }
}

export async function writeMcpConfig(config: McpConfig) {
  (await cookies()).set(MCP_CONFIG_COOKIE, JSON.stringify(config), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export interface McpStatus {
  id: string; label: string; blurb: string; url: string | null;
  transport: "http" | "stdio" | "builtin"; enabled: boolean; custom: boolean;
  hasKey: boolean; keyHint?: string; toolsHint: string;
}

export async function listMcpStatus(): Promise<McpStatus[]> {
  const [config, vault] = await Promise.all([readMcpConfig(), readVault()]);
  const builtins: McpStatus[] = MCP_SERVERS.map((s) => ({
    id: s.id, label: s.label, blurb: s.blurb,
    url: config.urls[s.id] ?? s.url, transport: s.transport,
    enabled: config.enabled[s.id] ?? s.defaultEnabled,
    custom: false, hasKey: Boolean(vault[mcpVaultId(s.id)]),
    keyHint: s.keyHint, toolsHint: s.toolsHint,
  }));
  const customs: McpStatus[] = config.custom.map((c) => ({
    id: c.id, label: c.label, blurb: c.blurb || "Custom MCP server.",
    url: config.urls[c.id] ?? c.url, transport: "http",
    enabled: config.enabled[c.id] ?? true,
    custom: true, hasKey: Boolean(vault[mcpVaultId(c.id)]),
    toolsHint: "Tools load live from the server.",
  }));
  return [...builtins, ...customs];
}

export async function resolveMcpEndpoint(id: string): Promise<{ url: string; label: string; enabled: boolean } | null> {
  const all = await listMcpStatus();
  const found = all.find((s) => s.id === id);
  if (!found || !found.url) return null;
  return { url: found.url, label: found.label, enabled: found.enabled };
}

export const saveMcpKey = (id: string, key: string) => saveConnectorKey(mcpVaultId(id), key, false);
export const removeMcpKey = (id: string) => removeConnector(mcpVaultId(id));

interface JsonRpcResponse {
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

function parseRpc(text: string): JsonRpcResponse | null {
  // Streamable HTTP may answer JSON or SSE (data: lines). Take the last data payload.
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    try { return JSON.parse(trimmed) as JsonRpcResponse; } catch { return null; }
  }
  let last: JsonRpcResponse | null = null;
  for (const line of trimmed.split("\n")) {
    const t = line.trim();
    if (!t.startsWith("data:")) continue;
    try { last = JSON.parse(t.slice(5).trim()) as JsonRpcResponse; } catch { /* keep scanning */ }
  }
  return last;
}

async function rpc(url: string, apiKey: string | null, method: string, params: unknown, sessionId?: string | null) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  return { status: res.status, sessionId: res.headers.get("mcp-session-id"), body: parseRpc(text), raw: text.slice(0, 300) };
}

export interface McpTool {
  name: string;
  description?: string;
  readOnly?: boolean;
  inputSchema?: unknown;
}

async function mcpSession(id: string) {
  const endpoint = await resolveMcpEndpoint(id);
  if (!endpoint) {
    const def = findMcpServer(id);
    throw new Error(def?.transport === "stdio"
      ? `${def.label} needs a reachable https endpoint in its Settings to call it from chat.`
      : "Unknown or unconfigured MCP server.");
  }
  if (!endpoint.enabled) throw new Error(`${endpoint.label} is turned off. Flip its power switch in the MCP panel.`);
  const apiKey = await getConnectorKey(mcpVaultId(id));
  const init = await rpc(endpoint.url, apiKey, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "anthony-freechat", version: "1.0.0" },
  });
  if (init.status >= 400 || init.body?.error) {
    throw new Error(`MCP initialize failed (${init.status})${init.body?.error?.message ? `: ${init.body.error.message}` : ""}. Check endpoint/key.`);
  }
  // Best-effort initialized notification (no id, some servers 202 it).
  await fetch(endpoint.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(init.sessionId ? { "Mcp-Session-Id": init.sessionId } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return { ...endpoint, apiKey, sessionId: init.sessionId };
}

function isBuiltinBrowser(id: string, url: string | null | undefined) {
  return id === "playwright" && (!url || url === "builtin://browser");
}

export async function listMcpTools(id: string): Promise<McpTool[]> {
  const status = (await listMcpStatus()).find((s) => s.id === id);
  if (status && isBuiltinBrowser(id, status.url)) {
    if (!status.enabled) throw new Error("Playwright is turned off. Flip its power switch in the MCP panel.");
    return BROWSER_TOOLS.map((t) => ({ name: t.name, description: t.description, readOnly: t.readOnly, inputSchema: t.inputSchema }));
  }
  const s = await mcpSession(id);
  const res = await rpc(s.url, s.apiKey, "tools/list", {}, s.sessionId);
  if (res.body?.error) throw new Error(res.body.error.message || "tools/list failed.");
  const tools = (res.body?.result?.tools ?? []) as Array<Record<string, unknown>>;
  return tools.map((t) => ({
    name: String(t.name ?? ""),
    description: typeof t.description === "string" ? t.description : undefined,
    readOnly: (t.annotations as { readOnlyHint?: boolean } | undefined)?.readOnlyHint,
    inputSchema: t.inputSchema,
  })).filter((t) => t.name);
}

export async function callMcpTool(
  id: string, tool: string, args: Record<string, unknown>, approved: boolean,
): Promise<{ ok: boolean; needsApproval?: boolean; readOnly?: boolean; result?: unknown; error?: string }> {
  try {
    const status = (await listMcpStatus()).find((s) => s.id === id);
    if (status && isBuiltinBrowser(id, status.url)) {
      if (!status.enabled) return { ok: false, error: "Playwright is turned off. Flip its power switch in the MCP panel." };
      const def = BROWSER_TOOLS.find((t) => t.name === tool);
      if (!def) return { ok: false, error: `Tool "${tool}" not found. Available: ${BROWSER_TOOLS.map((t) => t.name).join(", ")}` };
      if (!def.readOnly && !approved) return { ok: false, needsApproval: true, readOnly: def.readOnly };
      return { ok: true, readOnly: def.readOnly, result: await callBrowserTool(tool, args) };
    }
    const tools = await listMcpTools(id);
    const def = tools.find((t) => t.name === tool);
    if (!def) return { ok: false, error: `Tool "${tool}" not found on this server. Available: ${tools.map((t) => t.name).slice(0, 20).join(", ")}` };
    if (def.readOnly !== true && !approved) {
      return { ok: false, needsApproval: true, readOnly: def.readOnly };
    }
    const s = await mcpSession(id);
    const res = await rpc(s.url, s.apiKey, "tools/call", { name: tool, arguments: args }, s.sessionId);
    if (res.body?.error) return { ok: false, error: res.body.error.message || "tools/call failed." };
    return { ok: true, readOnly: def.readOnly, result: res.body?.result ?? null };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}
