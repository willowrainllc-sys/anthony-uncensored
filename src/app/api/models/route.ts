import { resolveModelOptions } from "@/lib/model-router";
import { AUTO_MODEL } from "@/lib/model-catalog";
import { ownHostStatus } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns the model catalogue with live availability. The picker uses this so
 * it never shows a model that the current deployment can't actually run.
 * Auto is always first and always available.
 */
export async function GET() {
  const models = resolveModelOptions();
  return Response.json(
    {
      ok: true,
      auto: AUTO_MODEL,
      // Honest own-host state: seated only when gateway env is set.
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
