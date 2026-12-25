import { resolveModelOptions } from "@/lib/model-router";
import { AUTO_MODEL } from "@/lib/model-catalog";
import { autoModelStatus, my1214Status, ownHostStatus } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns the model catalogue with live availability. The picker uses this so
 * it never shows a model that the current deployment can't actually run.
 * Auto is always first: MY_1214_* first when seated, then own-host Ollama
 * (gen-x) 9B. No commercial/free/HF fallback — neither seated is honest
 * MY UNCENSORED MODEL NOT ANSWERING. HF entries are explicit-pick only.
 */
export async function GET() {
  const models = resolveModelOptions();
  const autoStatus = autoModelStatus();
  return Response.json(
    {
      ok: true,
      auto: {
        ...AUTO_MODEL,
        engine: autoStatus.engine ?? undefined,
        servedModel: autoStatus.servedModel ?? undefined,
        status: autoStatus.status === "seated" ? "ready" : "local",
      },
      // Disclosure slots: seated != answering; a chat receipt proves answering.
      autoStatus,
      my1214: my1214Status(),
      ownHost: ownHostStatus(),
      models,
      counts: {
        ready: models.filter((m) => m.status === "ready").length,
        total: models.length,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
