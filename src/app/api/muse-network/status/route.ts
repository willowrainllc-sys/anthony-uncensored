import { museNetworkStatus } from "@/lib/muse-network-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * MUSE-NETWORK-1 public status: honest REVIEW PENDING (submitted
 * Dec 24, 2026, awaiting Muse review, not approved/connected), the
 * per-app label for this host, the existing MCP endpoint, and the
 * approval-gated bridge routes. No user data, no secrets.
 */
export function GET(request: Request) {
  return Response.json(museNetworkStatus(request.headers.get("host")), {
    headers: { "Cache-Control": "no-store" },
  });
}
