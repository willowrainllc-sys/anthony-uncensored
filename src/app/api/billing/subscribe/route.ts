import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getBillingStatus, paymentLinkUrl, PLAN } from "@/lib/billing";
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

  const status = await getBillingStatus(session);
  if (status.reason === "subscribed") {
    return Response.json(
      { error: "You already have an active subscription." },
      { status: 409 },
    );
  }
  // Admins are unlimited without paying — never send them to Checkout.
  if (status.reason === "admin") {
    return Response.json(
      { error: "Admin accounts already have unlimited access." },
      { status: 409 },
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    // No secret key seated yet: use the hosted Stripe Payment Link for this
    // app's $15 price. client_reference_id carries the owner key into the
    // checkout.session.completed webhook, which verifies with the seated
    // webhook secret and grants Pro. No trial on the link or the price.
    const link = paymentLinkUrl();
    if (!link) {
      return Response.json(
        { error: "Payments aren't configured yet." },
        { status: 503 },
      );
    }
    const url = new URL(link);
    url.searchParams.set("client_reference_id", session.ownerKey);
    if (session.user.email) {
      url.searchParams.set("prefilled_email", session.user.email);
    }
    return Response.json({ url: url.toString(), via: "payment_link" });
  }

  // Locked model: NO trial, no card upfront. Free = 10 chats + 5 images/day;
  // Pro = $15.00/month unlimited, charged today, auto-renews, cancel anytime.
  // Never set subscription_data.trial_period_days here or on the price.
  const origin = originOf(request);

  try {
    const priceId = PLAN.priceId || (await getOrCreatePriceId(stripe, PLAN.lookupKey, PLAN.amount, PLAN.currency.toLowerCase(), PLAN.name));

    const checkout = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: session.user.email || undefined,
      client_reference_id: session.ownerKey,
      allow_promotion_codes: true,
      payment_method_collection: "always",
      custom_text: {
        submit: {
          message:
            "$15.00/month, charged today and auto-renewing monthly. No trial. Cancel anytime from Plan & billing.",
        },
      },
      subscription_data: {
        description: PLAN.terms,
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
    }, {
      // Double-click / retry within 10 minutes reuses one Checkout session
      // instead of minting a second payable session for the same owner.
      idempotencyKey: `checkout:${session.ownerKey}:${priceId}:${Math.floor(Date.now() / 600000)}`,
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
