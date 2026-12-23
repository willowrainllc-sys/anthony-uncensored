import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { MCP_SCOPE } from "@/lib/mcp-catalog";
import { assertSafeMcpUrl } from "@/lib/mcp-core";
import {
  callMcpTool, isKnownMcpId, listMcpStatus, listMcpTools, readMcpConfig,
  removeMcpKey, saveMcpKey, writeMcpConfig,
} from "@/lib/mcp-server";
import { mintApprovalToken, verifyApprovalToken } from "@/lib/tool-approval";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const MAX_CUSTOM = 20;

function checkEndpoint(raw: string): string | Response {
  try {
    return assertSafeMcpUrl(raw).toString();
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const servers = await listMcpStatus(session.ownerKey);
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
    tool?: string; args?: Record<string, unknown>; approvalToken?: string;
  };
  const config = await readMcpConfig(session.ownerKey);
  const opts = { ownerKey: session.ownerKey };

  switch (body.action) {
    case "toggle": {
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      if (!(await isKnownMcpId(body.id, session.ownerKey))) {
        return Response.json({ error: `Unknown MCP server "${body.id}".` }, { status: 404 });
      }
      config.enabled[body.id] = Boolean(body.enabled);
      await writeMcpConfig(config, session.ownerKey);
      return Response.json({ ok: true, id: body.id, enabled: config.enabled[body.id] });
    }
    case "settings": {
      // Endpoint override + optional API key (encrypted vault).
      // Empty url clears the override (Playwright falls back to built-in).
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      if (!(await isKnownMcpId(body.id, session.ownerKey))) {
        return Response.json({ error: `Unknown MCP server "${body.id}".` }, { status: 404 });
      }
      if (body.url !== undefined) {
        const url = body.url.trim();
        if (url) {
          const checked = checkEndpoint(url);
          if (checked instanceof Response) return checked;
          config.urls[body.id] = checked;
        } else {
          delete config.urls[body.id];
        }
        await writeMcpConfig(config, session.ownerKey);
      }
      if (body.apiKey?.trim()) await saveMcpKey(body.id, body.apiKey.trim(), session.ownerKey);
      return Response.json({ ok: true });
    }
    case "add": {
      const label = body.label?.trim().slice(0, 60);
      const url = body.url?.trim() || "";
      if (!label) return Response.json({ error: "Name the MCP server." }, { status: 400 });
      const checked = checkEndpoint(url);
      if (checked instanceof Response) return checked;
      const id = `custom-${slug(label) || "mcp"}`;
      const isNew = !config.custom.some((c) => c.id === id);
      if (isNew && config.custom.length >= MAX_CUSTOM) {
        return Response.json({ error: `Custom server limit (${MAX_CUSTOM}) reached — delete one first.` }, { status: 400 });
      }
      config.custom = [...config.custom.filter((c) => c.id !== id), { id, label, url: checked, blurb: body.blurb?.trim().slice(0, 200) }];
      config.enabled[id] = true;
      await writeMcpConfig(config, session.ownerKey);
      if (body.apiKey?.trim()) await saveMcpKey(id, body.apiKey.trim(), session.ownerKey);
      return Response.json({ ok: true, id });
    }
    case "test":
    case "tools": {
      if (!body.id) return Response.json({ error: "Missing server id." }, { status: 400 });
      try {
        const tools = await listMcpTools(body.id, opts);
        return Response.json({ ok: true, count: tools.length, tools });
      } catch (error) {
        return Response.json({ ok: false, error: (error as Error).message }, { status: 502 });
      }
    }
    case "call": {
      // Agent tool execution. Non-read-only tools need a server-minted
      // approval token bound to owner+server/tool+exact args (first POST
      // returns 409 + token + summary; UI confirms, then re-POSTs). A
      // client-asserted `approved` flag is no longer accepted.
      if (!body.id || !body.tool) return Response.json({ error: "Missing server id or tool." }, { status: 400 });
      if (body.args !== undefined && (typeof body.args !== "object" || body.args === null || Array.isArray(body.args))) {
        return Response.json({ error: "args must be a JSON object." }, { status: 400 });
      }
      const toolKey = `mcp:${body.id}/${body.tool}`;
      const approved = verifyApprovalToken(
        body.approvalToken, session.ownerKey, toolKey, body.args ?? {},
      );
      const outcome = await callMcpTool(body.id, body.tool, body.args ?? {}, approved, opts);
      if (outcome.needsApproval) {
        return Response.json(
          {
            ok: false, needsApproval: true,
            error: "Write tool — approval required.",
            approvalToken: mintApprovalToken(session.ownerKey, toolKey, body.args ?? {}),
            summary: { tool: toolKey, args: body.args ?? {} },
          },
          { status: 409 },
        );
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
  if (!(await isKnownMcpId(body.id, session.ownerKey))) {
    return Response.json({ error: `Unknown MCP server "${body.id}".` }, { status: 404 });
  }
  const config = await readMcpConfig(session.ownerKey);
  const wasCustom = config.custom.some((c) => c.id === body.id);
  config.custom = config.custom.filter((c) => c.id !== body.id);
  delete config.urls[body.id];
  if (!wasCustom) config.enabled[body.id] = false; // built-ins: delete = disconnect + off
  else delete config.enabled[body.id];
  await writeMcpConfig(config, session.ownerKey);
  await removeMcpKey(body.id, session.ownerKey);
  return Response.json({ ok: true, removed: wasCustom });
}
