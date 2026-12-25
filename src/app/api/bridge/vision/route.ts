import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { bridgeStatus, probeVision, sendToVision } from "@/lib/bridge";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// BRIDGE-1 outbound: GET = honest status (+peer probe when seated, no secrets).
// POST = signed-in only, forwards task/message to Vision; 503 when not seated.
export async function GET() {
  const { reachable, peer } = await probeVision();
  return Response.json(bridgeStatus(reachable, peer), { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers).catch(() => null);
  if (!session) return Response.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const input = await request.json().catch(() => ({}));
  const out = await sendToVision(input);
  return Response.json(out.body, { status: out.status, headers: { "Cache-Control": "no-store" } });
}
