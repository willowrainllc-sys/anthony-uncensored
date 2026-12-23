import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { executeTool, listToolStatuses } from "@/lib/connector-tools";
import { getBillingStatus } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tool registry with per-tool connected/blocked status. */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const access = await getBillingStatus(session).catch(() => null);
  return Response.json({ ok: true, tools: await listToolStatuses(access?.reason === "admin") });
}

/**
 * Execute a connector tool. Write tools require approved:true — the
 * dashboard/chat approval step sets it only after the user confirms
 * the exact tool + arguments.
 */
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    tool?: string;
    args?: Record<string, unknown>;
    approved?: boolean;
  };
  if (!body.tool) return Response.json({ error: "Missing tool id." }, { status: 400 });
  if (
    body.args !== undefined &&
    (typeof body.args !== "object" || body.args === null || Array.isArray(body.args))
  ) {
    return Response.json({ error: "args must be an object." }, { status: 400 });
  }
  const access = await getBillingStatus(session).catch(() => null);
  const outcome = await executeTool(body.tool, body.args ?? {}, {
    approved: body.approved === true,
    allowEnvToken: access?.reason === "admin",
  });
  return Response.json(outcome, { status: outcome.ok ? 200 : outcome.needsApproval ? 409 : 400 });
}
