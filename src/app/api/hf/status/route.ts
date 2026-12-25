import { hfStatus } from "@/lib/hf";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// HF-BIGTHREE-1: honest seated/not status, token value never returned.
export async function GET() {
  return Response.json(await hfStatus(), { headers: { "Cache-Control": "no-store" } });
}
