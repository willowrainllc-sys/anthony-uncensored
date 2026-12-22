import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getBillingStatus, PLAN } from "@/lib/billing";
import { getStripe, getOrCreatePriceId } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function originOf(request: NextRequest) {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in to subscribe." }, { status: 401 });
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json(
      {
        error:
          "Payments aren't configured yet. Add STRIPE_SECRET_KEY to the environment.",
      },
      { status: 503 },
    );
  }

  const status = await getBillingStatus(session);
  if (status.reason === "subscribed") {
    return Response.json(
      { error: "You already have an active subscription." },
      { status: 409 },
    );
  }

  // The app grants a 5-day trial on account creation, so checkout starts
  // billing immediately once the user chooses to subscribe.
  const origin = originOf(request);

  try {
    const priceId = await getOrCreatePriceId(
      stripe,
      PLAN.lookupKey,
      PLAN.amount,
      PLAN.currency.toLowerCase(),
      PLAN.name,
    );

    const checkout = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: session.user.email || undefined,
      client_reference_id: session.ownerKey,
      allow_promotion_codes: true,
      subscription_data: {
        metadata: {
          ownerKey: session.ownerKey,
          productId: PLAN.id,
          productName: PLAN.name,
        },
      },
      metadata: {
        ownerKey: session.ownerKey,
        productId: PLAN.id,
        productName: PLAN.name,
      },
      success_url: `${origin}/billing?status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/billing?status=cancelled`,
    });

    if (!checkout.url) {
      throw new Error("Stripe returned no checkout URL");
    }

    return Response.json({ url: checkout.url });
  } catch (error) {
    const message = (error as Error).message ?? "unknown error";
    console.error("[billing] checkout failed:", message);
    return Response.json(
      { error: "Could not start checkout. Please try again." },
      { status: 502 },
    );
  }
}
