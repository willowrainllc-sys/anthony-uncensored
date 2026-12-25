import { hfSearch } from "@/lib/hf";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// HF-BIGTHREE-1: hub search models|datasets|spaces, keyless works.
export async function GET(request: Request) {
  const u = new URL(request.url);
  const { status, body } = await hfSearch(u.searchParams.get("type") || "models", u.searchParams.get("q") || "", u.searchParams.get("limit") || "10");
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
