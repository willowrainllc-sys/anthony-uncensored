import { NextRequest } from "next/server";
import Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import {
  syncCheckoutSession,
  syncInvoicePeriod,
  syncSubscription,
} from "@/lib/stripe-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe calls this server to server, so subscriptions activate and cancel even
 * if the buyer closes the tab. Signature verification happens first; only then
 * do we touch the database, and every update is idempotent.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return Response.json({ error: "Not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Missing signature." }, { status: 400 });
  }

  const raw = await request.text();
  let event: Stripe.Event;
  try {
    // Signature verification is an HMAC with the webhook secret; it does
    // not need the API secret key, so payment-link purchases verify even
    // before STRIPE_SECRET_KEY is seated.
    event = Stripe.webhooks.constructEvent(raw, signature, secret);
  } catch (error) {
    console.error("[billing] bad webhook signature:", (error as Error).message);
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    await handleEvent(event);
  } catch (error) {
    console.error("[billing] webhook handler error:", (error as Error).message);
    // A 500 tells Stripe to retry; the handler is idempotent so that's safe.
    return Response.json({ error: "Handler failed." }, { status: 500 });
  }

  return Response.json({ received: true });
}

async function handleEvent(event: Stripe.Event) {
  const stripe = getStripe();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id;
      if (subscriptionId && stripe) {
        const subscription =
          await stripe.subscriptions.retrieve(subscriptionId);
        await syncSubscription(subscription, session.client_reference_id);
      } else {
        // Payment-link purchase without a seated secret key: sync straight
        // from the verified event payload (owner in client_reference_id).
        await syncCheckoutSession(session);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await syncSubscription(event.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.payment_failed":
    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      // Stripe moved the invoice's subscription under `parent` in v2025+;
      // older payloads still carry a top-level `subscription`.
      const fromParent = invoice.parent?.subscription_details?.subscription;
      const legacy = (invoice as { subscription?: string | { id: string } | null })
        .subscription;
      const raw = fromParent ?? legacy;
      const subscriptionId =
        typeof raw === "string" ? raw : raw?.id;
      if (subscriptionId && stripe) {
        const subscription =
          await stripe.subscriptions.retrieve(subscriptionId);
        await syncSubscription(subscription);
      } else if (subscriptionId) {
        await syncInvoicePeriod(invoice, subscriptionId);
      }
      break;
    }
    default:
      // Every other event is acknowledged and ignored.
      break;
  }
}
