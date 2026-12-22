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
export async function syncSubscription(subscription: Stripe.Subscription) {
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

  const ownerKey = (subscription.metadata?.ownerKey ?? "").trim();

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
          subscription.items.data[0]?.price?.unit_amount ?? 1499,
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
