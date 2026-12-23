import "server-only";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "./db";
import { purchases } from "./billing-schema";

const FORWARD_ONLY: Record<string, number> = {
  incomplete: 0,
  incomplete_expired: 1,
  trialing: 2,
  active: 3,
  past_due: 4,
  unpaid: 5,
  canceled: 6,
};

function toDate(seconds: number | null | undefined) {
  return typeof seconds === "number" ? new Date(seconds * 1000) : null;
}

/**
 * Idempotently syncs a subscription row from the provider's canonical object.
 * Statuses only move forward, so duplicate and out-of-order webhook deliveries
 * (and in-app confirmation) can call this repeatedly without regressing access.
 */
export async function syncSubscription(
  subscription: Stripe.Subscription,
  fallbackOwnerKey?: string | null,
) {
  const ref = subscription.id;
  const [existing] = await db
    .select()
    .from(purchases)
    .where(
      and(eq(purchases.provider, "stripe"), eq(purchases.providerRef, ref)),
    )
    .limit(1);

  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  // `current_period_end` lives on subscription items in recent API versions;
  // fall back to the legacy top-level field when present.
  const periodEnd =
    (subscription as unknown as { current_period_end?: number })
      .current_period_end ??
    subscription.items.data[0]?.current_period_end ??
    null;

  const next = {
    status: subscription.status,
    currentEnd: toDate(periodEnd),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    customerId,
    updatedAt: new Date(),
  };

  const ownerKey = (subscription.metadata?.ownerKey ?? fallbackOwnerKey ?? "").trim();

  if (!existing) {
    if (!ownerKey) return;
    await db
      .insert(purchases)
      .values({
        userId: ownerKey,
        type: "subscription",
        productId: subscription.metadata?.productId || "pro-monthly",
        productName: subscription.metadata?.productName || "Anthony Pro",
        amount:
          subscription.items.data[0]?.price?.unit_amount ?? 1500,
        currency:
          subscription.items.data[0]?.price?.currency?.toUpperCase() ?? "USD",
        provider: "stripe",
        providerRef: ref,
        ...next,
      })
      .onConflictDoNothing({ target: purchases.providerRef });
    return;
  }

  const current = FORWARD_ONLY[existing.status] ?? 0;
  const incoming = FORWARD_ONLY[next.status] ?? current;
  const status =
    incoming < current ? existing.status : next.status;

  await db
    .update(purchases)
    .set({ ...next, status })
    .where(eq(purchases.id, existing.id));
}

/**
 * Payment-link checkout sync without an API secret key: everything needed
 * is in the signature-verified checkout.session.completed payload. The
 * owner key arrives as client_reference_id (set by the subscribe route);
 * subscription.updated/deleted events then maintain status by providerRef.
 */
export async function syncCheckoutSession(session: Stripe.Checkout.Session) {
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
  const ownerKey = (session.client_reference_id ?? "").trim();
  if (!subscriptionId || !ownerKey) return;
  if (session.payment_status !== "paid") return;

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : (session.customer?.id ?? null);
  // Monthly plan: access through ~31 days after checkout; renewal
  // invoice.paid / subscription.updated events extend currentEnd.
  const currentEnd = new Date((session.created + 31 * 24 * 3600) * 1000);
  const app = session.metadata?.app ?? "";
  const productName = app.startsWith("freechat")
    ? "Freechat Pro"
    : "Anthony Pro";

  const [existing] = await db
    .select()
    .from(purchases)
    .where(
      and(
        eq(purchases.provider, "stripe"),
        eq(purchases.providerRef, subscriptionId),
      ),
    )
    .limit(1);

  if (!existing) {
    await db
      .insert(purchases)
      .values({
        userId: ownerKey,
        type: "subscription",
        productId: session.metadata?.productId || "pro-monthly",
        productName,
        amount: session.amount_total ?? 1500,
        currency: (session.currency ?? "usd").toUpperCase(),
        status: "active",
        provider: "stripe",
        providerRef: subscriptionId,
        customerId,
        currentEnd,
        cancelAtPeriodEnd: false,
        paidAt: new Date(session.created * 1000),
      })
      .onConflictDoNothing({ target: purchases.providerRef });
    return;
  }

  await db
    .update(purchases)
    .set({
      userId: existing.userId ?? ownerKey,
      status: "active",
      customerId: customerId ?? existing.customerId,
      currentEnd:
        existing.currentEnd && existing.currentEnd > currentEnd
          ? existing.currentEnd
          : currentEnd,
      updatedAt: new Date(),
    })
    .where(eq(purchases.id, existing.id));
}

/** Renewal/failure period maintenance from the invoice payload alone. */
export async function syncInvoicePeriod(
  invoice: Stripe.Invoice,
  subscriptionId: string,
) {
  const [existing] = await db
    .select()
    .from(purchases)
    .where(
      and(
        eq(purchases.provider, "stripe"),
        eq(purchases.providerRef, subscriptionId),
      ),
    )
    .limit(1);
  if (!existing) return;
  const lineEnd = invoice.lines?.data?.[0]?.period?.end;
  const paid = invoice.status === "paid";
  await db
    .update(purchases)
    .set({
      status: paid ? "active" : existing.status,
      currentEnd: lineEnd ? toDate(lineEnd) : existing.currentEnd,
      paidAt: paid ? new Date() : existing.paidAt,
      updatedAt: new Date(),
    })
    .where(eq(purchases.id, existing.id));
}
