import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getBillingStatus } from "@/lib/billing";
import { readQuota } from "@/lib/free-quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const billing = await getBillingStatus(session);
  const quota = readQuota(
    request.headers.get("cookie"),
    session.ownerKey,
    request.headers.get("x-timezone"),
  );
  const unlimited =
    billing.reason === "subscribed" || billing.reason === "admin";
  return Response.json({
    ok: true,
    subscribed: unlimited,
    admin: billing.reason === "admin",
    unlimited,
    ...quota,
    remaining: unlimited ? null : quota.remaining,
    imagesRemaining: unlimited ? null : quota.imagesRemaining,
    reset: "midnight in your timezone",
  });
}
