import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import {
  CONNECTOR_DOMAINS,
  CONNECTORS_WIRED_MARKER,
  PRIORITY_CONNECTOR_IDS,
  allConnectorSetup,
} from "@/lib/connectors-setup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Owner setup checklist (CONNECTORS-WIRED-1), signed-in only.
 * Per provider: env NAMES still missing (never values), redirect URIs
 * for BOTH domains, owner steps, exact block reasons, and tool ids.
 * Seat the named env in BOTH Vercel projects; grants stay per-domain.
 */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const providers = allConnectorSetup();
  return Response.json({
    ok: true,
    marker: CONNECTORS_WIRED_MARKER,
    domains: CONNECTOR_DOMAINS,
    note: "Env names only — no secret values. Seat env in both Vercel projects and redeploy; each user grants separately on each domain.",
    priority: providers.filter((p) =>
      (PRIORITY_CONNECTOR_IDS as readonly string[]).includes(p.id),
    ),
    providers,
  });
}
