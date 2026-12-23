import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { MCP_SCOPE } from "@/lib/mcp-catalog";
import {
  callMcpTool, listMcpStatus, listMcpTools, readMcpConfig,
  removeMcpKey, saveMcpKey, writeMcpConfig,
} from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const servers = await listMcpStatus();
  return Response.json({
    ok: true, scope: MCP_SCOPE,
    enabled: servers.filter((s) => s.enabled),
    available: servers.filter((s) => !s.enabled),
    servers,
  });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string; id?: string; enabled?: boolean; url?: string;
    apiKey?: string; label?: string; blurb?: string;
    tool?: string; args?: Record<string, unknown>; approved?: boolean;
  };
  const config = await readMcpConfig();

  switch (body.action) {
    case "toggle": {
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      config.enabled[body.id] = Boolean(body.enabled);
      await writeMcpConfig(config);
      return Response.json({ ok: true, id: body.id, enabled: config.enabled[body.id] });
    }
    case "settings": {
      // Endpoint override + optional API key (encrypted vault).
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      if (body.url !== undefined) {
        const url = body.url.trim();
        if (url && url !== "builtin://browser" && !/^https:\/\//.test(url)) {
          return Response.json({ error: "Endpoint must be an https:// MCP URL." }, { status: 400 });
        }
        if (url && url !== "builtin://browser") config.urls[body.id] = url; else delete config.urls[body.id];
        await writeMcpConfig(config);
      }
      if (body.apiKey?.trim()) await saveMcpKey(body.id, body.apiKey.trim());
      return Response.json({ ok: true });
    }
    case "add": {
      const label = body.label?.trim();
      const url = body.url?.trim() || "";
      if (!label) return Response.json({ error: "Name the MCP server." }, { status: 400 });
      if (!/^https:\/\//.test(url)) {
        return Response.json({ error: "Endpoint must be an https:// MCP URL." }, { status: 400 });
      }
      const id = `custom-${slug(label) || "mcp"}`;
      config.custom = [...config.custom.filter((c) => c.id !== id), { id, label, url, blurb: body.blurb?.trim() }];
      config.enabled[id] = true;
      await writeMcpConfig(config);
      if (body.apiKey?.trim()) await saveMcpKey(id, body.apiKey.trim());
      return Response.json({ ok: true, id });
    }
    case "test":
    case "tools": {
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      try {
        const tools = await listMcpTools(body.id);
        return Response.json({ ok: true, count: tools.length, tools });
      } catch (error) {
        return Response.json({ ok: false, error: (error as Error).message }, { status: 502 });
      }
    }
    case "call": {
      // Agent tool execution. Non-read-only tools need explicit approval.
      if (!body.id || !body.tool) return Response.json({ error: "Missing server id or tool." }, { status: 400 });
      const outcome = await callMcpTool(body.id, body.tool, body.args ?? {}, Boolean(body.approved));
      if (outcome.needsApproval) {
        return Response.json({ ok: false, needsApproval: true, error: "Write tool — approval required." }, { status: 409 });
      }
      return Response.json(outcome, { status: outcome.ok ? 200 : 502 });
    }
    default:
      return Response.json({ error: "Unknown action." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
  const config = await readMcpConfig();
  const wasCustom = config.custom.some((c) => c.id === body.id);
  config.custom = config.custom.filter((c) => c.id !== body.id);
  delete config.urls[body.id];
  if (!wasCustom) config.enabled[body.id] = false; // built-ins: delete = disconnect + off
  else delete config.enabled[body.id];
  await writeMcpConfig(config);
  await removeMcpKey(body.id);
  return Response.json({ ok: true, removed: wasCustom });
}
