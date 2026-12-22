import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { syncSubscription } from "@/lib/stripe-sync";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Called by the billing page right after Checkout returns, so the plan shows
 * instantly instead of waiting for the webhook. The webhook remains the source
 * of truth and the two are idempotent together.
 */
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json({ error: "Payments aren't configured." }, { status: 503 });
  }

  let body: { sessionId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  if (!sessionId.startsWith("cs_")) {
    return Response.json({ error: "Invalid checkout session." }, { status: 400 });
  }

  try {
    const checkout = await stripe.checkout.sessions.retrieve(sessionId);
    // Only the buyer who created the session may confirm it.
    if (checkout.client_reference_id !== session.ownerKey) {
      return Response.json({ error: "Not your checkout." }, { status: 403 });
    }
    const subscriptionId =
      typeof checkout.subscription === "string"
        ? checkout.subscription
        : checkout.subscription?.id;
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await syncSubscription(subscription);
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[billing] confirm failed:", (error as Error).message);
    return Response.json({ error: "Could not confirm." }, { status: 502 });
  }
}
