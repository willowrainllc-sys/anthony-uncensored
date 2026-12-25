import { hfChat } from "@/lib/hf";
import { resolveSession } from "@/lib/session";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// HF-BIGTHREE-1: explicit HF router inference, signed-in only so token quota
// is not burned publicly. Never a fallback for the default uncensored brain.
export async function POST(request: Request) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in to use Hugging Face lane." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { model?: unknown; prompt?: unknown };
  const model = typeof body.model === "string" ? body.model : "";
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!model || !prompt) return Response.json({ error: "model and prompt required" }, { status: 400 });
  const { status, body: out } = await hfChat(model, prompt);
  return Response.json(out, { status, headers: { "Cache-Control": "no-store" } });
}
