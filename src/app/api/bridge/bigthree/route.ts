import { NextRequest } from "next/server";
import { bridgeInbox, bridgeStatus, inboundAuth, receiveFromVision } from "@/lib/bridge";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// BRIDGE-1 inbound (Vision -> Anthony/FreeChat): Bearer BRIDGE_TOKEN only.
// GET ?action=status = status + inbox; POST {action:task|message,...} = ack.
export async function GET(request: NextRequest) {
  const denied = inboundAuth(request.headers.get("authorization"));
  if (denied) return Response.json(denied.body, { status: denied.status });
  return Response.json({ ...bridgeStatus(true), inboxItems: bridgeInbox() },
    { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const denied = inboundAuth(request.headers.get("authorization"));
  if (denied) return Response.json(denied.body, { status: denied.status });
  const out = receiveFromVision(await request.json().catch(() => ({})));
  return Response.json(out.body, { status: out.status, headers: { "Cache-Control": "no-store" } });
}
