import "server-only";
import { cookies, headers } from "next/headers";
import { cookieDomainForHost } from "./oauth-helpers";
import {
  EMPTY_MCP_CONFIG, MCP_CONFIG_COOKIE, MCP_SERVERS, findMcpServer, mcpVaultId,
  type McpConfig, type McpTransport,
} from "./mcp-catalog";
import { getConnectorKey, readVault, removeConnector, saveConnectorKey } from "./connectors-vault";
import {
  McpHttpClient, callRemoteMcpTool, listRemoteMcpTools, needsApproval,
  type McpTool,
} from "./mcp-core";
import { BROWSER_TOOLS, callBrowserTool } from "./browser-tools";
import { OBSCURA_TOOLS, callObscuraTool, obscuraConfigured, type ObscuraEndpoint } from "./obscura-browser";
import {
  EXTENSION_TOOLS, callExtensionBrowserTool, extensionBridgeEnabled,
  onlineExtension,
} from "./playwright-bridge";

export type { McpTool } from "./mcp-core";

/**
 * MCP state: enable/disable + endpoint overrides + custom servers live in
 * an httpOnly config cookie (Global scope, per user/browser); API keys
 * live in the encrypted connector vault.
 *
 * Tool routing per server:
 *  - playwright, no endpoint override: paired Remote extension (real
 *    Chrome, signed-in) when PLAYWRIGHT_BRIDGE=extension and online;
 *    else Obscura AI browser (JS-rendered public pages) when the user
 *    seated+enabled its bridge endpoint in the MCP panel or
 *    OBSCURA_MCP_URL is set; else built-in fetch browser. Obscura
 *    failure falls back to built-in, named via via/obscuraError.
 *  - playwright with an https override, and every other server:
 *    Streamable-HTTP JSON-RPC via mcp-core (one session for
 *    initialize -> tools/list -> approval check -> tools/call).
 *
 * (The deployed panel originally fetched "builtin://browser" as a URL;
 * the connectors-mcp-fix snapshot routes it locally — this version keeps
 * that routing and adds the extension bridge + mcp-core client.)
 */
export async function readMcpConfig(ownerKey?: string): Promise<McpConfig> {
  const raw = (await cookies()).get(MCP_CONFIG_COOKIE)?.value;
  if (!raw) return structuredClone(EMPTY_MCP_CONFIG);
  try {
    const parsed = JSON.parse(raw) as Partial<McpConfig> & { _owner?: string };
    // Config (custom servers, endpoint overrides, keys' presence) is
    // per-user: another signed-in user on this browser starts empty.
    if (ownerKey && parsed._owner && parsed._owner !== ownerKey) {
      return structuredClone(EMPTY_MCP_CONFIG);
    }
    return {
      enabled: parsed.enabled ?? {},
      urls: parsed.urls ?? {},
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
    };
  } catch {
    return structuredClone(EMPTY_MCP_CONFIG);
  }
}

export async function writeMcpConfig(config: McpConfig, ownerKey?: string) {
  // Owner-stamped + domain-scoped so www and apex share one config.
  const domain = cookieDomainForHost((await headers()).get("host"));
  (await cookies()).set(
    MCP_CONFIG_COOKIE,
    JSON.stringify(ownerKey ? { ...config, _owner: ownerKey } : config),
    {
      httpOnly: true, secure: true, sameSite: "lax", path: "/",
      maxAge: 60 * 60 * 24 * 365,
      ...(domain ? { domain } : {}),
    },
  );
}

export interface McpStatus {
  id: string; label: string; blurb: string; url: string | null;
  transport: McpTransport; enabled: boolean; custom: boolean;
  /** true when the user saved their own endpoint (vs catalogue default) */
  urlOverride: boolean;
  hasKey: boolean; keyHint?: string; toolsHint: string;
}

export async function listMcpStatus(ownerKey?: string): Promise<McpStatus[]> {
  const [config, vault] = await Promise.all([readMcpConfig(ownerKey), readVault(ownerKey)]);
  const builtins: McpStatus[] = MCP_SERVERS.map((s) => ({
    id: s.id, label: s.label, blurb: s.blurb,
    url: config.urls[s.id] ?? s.url, transport: s.transport,
    urlOverride: Boolean(config.urls[s.id]),
    enabled: config.enabled[s.id] ?? s.defaultEnabled,
    custom: false, hasKey: Boolean(vault[mcpVaultId(s.id)]),
    keyHint: s.keyHint, toolsHint: s.toolsHint,
  }));
  const customs: McpStatus[] = config.custom.map((c) => ({
    id: c.id, label: c.label, blurb: c.blurb || "Custom MCP server.",
    url: config.urls[c.id] ?? c.url, transport: "http" as const,
    urlOverride: Boolean(config.urls[c.id]),
    enabled: config.enabled[c.id] ?? true,
    custom: true, hasKey: Boolean(vault[mcpVaultId(c.id)]),
    toolsHint: "Tools load live from the server.",
  }));
  return [...builtins, ...customs];
}

/** Back-compat shim for callers of the previous mcp-server API. */
export async function resolveMcpEndpoint(
  id: string, ownerKey?: string,
): Promise<{ url: string; label: string; enabled: boolean } | null> {
  const found = (await listMcpStatus(ownerKey)).find((s) => s.id === id);
  if (!found || !found.url) return null;
  return { url: found.url, label: found.label, enabled: found.enabled };
}

/** Known id = catalogue server or a custom server in this user's config. */
export async function isKnownMcpId(id: string, ownerKey?: string): Promise<boolean> {
  if (findMcpServer(id)) return true;
  const config = await readMcpConfig(ownerKey);
  return config.custom.some((c) => c.id === id);
}

export const saveMcpKey = (id: string, key: string, ownerKey?: string) => saveConnectorKey(mcpVaultId(id), key, false, ownerKey);
export const removeMcpKey = (id: string, ownerKey?: string) => removeConnector(mcpVaultId(id), ownerKey);

export interface McpCallOptions {
  /** Signed-in owner: binds config/vault reads to this user and is
   *  needed for the Remote-extension bridge. */
  ownerKey?: string;
}

type Route =
  | { kind: "builtin"; label: string }
  | { kind: "obscura"; label: string; endpoint?: ObscuraEndpoint }
  | { kind: "extension"; label: string }
  | { kind: "http"; label: string; url: string };

async function resolveRoute(id: string, opts: McpCallOptions): Promise<Route> {
  const all = await listMcpStatus(opts.ownerKey);
  const found = all.find((s) => s.id === id);
  if (!found) {
    throw new Error(
      `Unknown MCP server "${id}". Servers: ${all.map((s) => s.id).join(", ")}.`,
    );
  }
  if (!found.enabled) {
    throw new Error(`${found.label} is turned off. Flip its power switch in the MCP panel.`);
  }
  if (found.transport === "builtin" && !found.urlOverride) {
    if (
      extensionBridgeEnabled() && opts.ownerKey &&
      onlineExtension(opts.ownerKey)
    ) {
      return { kind: "extension", label: found.label };
    }
    const obscura = all.find((s) => s.id === "obscura");
    if (obscura?.enabled && obscura.url) {
      const token = await getConnectorKey(mcpVaultId("obscura"), opts.ownerKey);
      return { kind: "obscura", label: obscura.label, endpoint: { url: obscura.url, token } };
    }
    if (obscuraConfigured()) return { kind: "obscura", label: found.label };
    return { kind: "builtin", label: found.label };
  }
  if (!found.url || found.url.startsWith("builtin://")) {
    throw new Error(
      `${found.label} has no reachable endpoint — set an https:// MCP endpoint in its Settings.`,
    );
  }
  return { kind: "http", label: found.label, url: found.url };
}

async function httpClient(
  id: string, route: { label: string; url: string }, ownerKey?: string,
) {
  const apiKey = await getConnectorKey(mcpVaultId(id), ownerKey);
  return new McpHttpClient({ url: route.url, apiKey, label: route.label, serverId: id });
}

export async function listMcpTools(
  id: string, opts: McpCallOptions = {},
): Promise<McpTool[]> {
  const route = await resolveRoute(id, opts);
  if (route.kind === "builtin") return BROWSER_TOOLS;
  if (route.kind === "obscura") return OBSCURA_TOOLS;
  if (route.kind === "extension") return EXTENSION_TOOLS;
  return listRemoteMcpTools(await httpClient(id, route, opts.ownerKey));
}

export async function callMcpTool(
  id: string, tool: string, args: Record<string, unknown>, approved: boolean,
  opts: McpCallOptions = {},
): Promise<{ ok: boolean; needsApproval?: boolean; readOnly?: boolean; result?: unknown; error?: string }> {
  try {
    const route = await resolveRoute(id, opts);
    if (route.kind === "http") {
      return callRemoteMcpTool(await httpClient(id, route, opts.ownerKey), tool, args, approved);
    }
    const tools =
      route.kind === "builtin" ? BROWSER_TOOLS
      : route.kind === "obscura" ? OBSCURA_TOOLS
      : EXTENSION_TOOLS;
    const def = tools.find((t) => t.name === tool);
    if (!def) {
      return {
        ok: false,
        error: `Tool "${tool}" not found on this server. Available: ${tools.map((t) => t.name).join(", ")}`,
      };
    }
    if (needsApproval(def) && !approved) {
      return { ok: false, needsApproval: true, readOnly: def.readOnly };
    }
    let result: unknown;
    if (route.kind === "extension") {
      result = await callExtensionBrowserTool(opts.ownerKey!, tool, args);
    } else if (route.kind === "obscura") {
      try {
        result = await callObscuraTool(tool, args, route.endpoint);
      } catch (error) {
        if (tool === "browser_screenshot") throw error;
        const fallback = await callBrowserTool(tool, args) as Record<string, unknown>;
        result = { ...fallback, obscuraError: (error as Error).message };
      }
    } else {
      result = await callBrowserTool(tool, args);
    }
    return { ok: true, readOnly: def.readOnly, result };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}
