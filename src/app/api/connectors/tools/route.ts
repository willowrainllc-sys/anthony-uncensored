import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { executeTool, listToolStatuses } from "@/lib/connector-tools";
import { getBillingStatus } from "@/lib/billing";
import { mintApprovalToken, verifyApprovalToken } from "@/lib/tool-approval";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tool registry with per-tool connected/blocked status. */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const access = await getBillingStatus(session).catch(() => null);
  return Response.json({
    ok: true,
    tools: await listToolStatuses(access?.reason === "admin", session.ownerKey),
  });
}

/**
 * Execute a connector tool.
 *
 * Write tools need a server-minted approval token, NOT a client-asserted
 * `approved: true` (any script with the session cookie could set that).
 * First POST (no token) -> 409 { needsApproval, approvalToken, summary }.
 * The UI shows the exact tool + args, and only after the user confirms
 * re-POSTs with the token; it is bound to owner+tool+args, expires in
 * 10 minutes, and is single-use. `approved` in the body is ignored.
 */
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    tool?: string;
    args?: Record<string, unknown>;
    approvalToken?: string;
  };
  if (!body.tool) return Response.json({ error: "Missing tool id." }, { status: 400 });
  if (
    body.args !== undefined &&
    (typeof body.args !== "object" || body.args === null || Array.isArray(body.args))
  ) {
    return Response.json({ error: "args must be an object." }, { status: 400 });
  }
  const args = body.args ?? {};
  const access = await getBillingStatus(session).catch(() => null);
  const approved = verifyApprovalToken(body.approvalToken, session.ownerKey, body.tool, args);
  const outcome = await executeTool(body.tool, args, {
    approved,
    allowEnvToken: access?.reason === "admin",
    ownerKey: session.ownerKey,
  });
  if (outcome.needsApproval) {
    return Response.json(
      {
        ...outcome,
        approvalToken: mintApprovalToken(session.ownerKey, body.tool, args),
        summary: { tool: body.tool, args },
      },
      { status: 409 },
    );
  }
  return Response.json(outcome, { status: outcome.ok ? 200 : 400 });
}
