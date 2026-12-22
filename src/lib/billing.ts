import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { purchases, type Purchase } from "./billing-schema";
import type { AppSession } from "./session";

/** Days of full access every new account gets before a subscription is required. */
export const TRIAL_DAYS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The single paid plan. Prices are in the provider's smallest unit (US cents). */
export const PLAN = {
  id: "pro-monthly",
  name: "Anthony Pro",
  amount: 1499,
  currency: "USD",
  interval: "month" as const,
  lookupKey: "anthony_pro_monthly_usd",
  blurb: "Unlimited chat and code, plus image generation.",
};

export const ACTIVE_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
] as const;

export function isBillingConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function formatPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount / 100);
}

export type AccessReason = "subscribed" | "trial" | "expired" | "sign_in";

export interface BillingStatus {
  /** Full access to chat, code and images. */
  hasAccess: boolean;
  reason: AccessReason;
  trialEndsAt: Date | null;
  subscription: Purchase | null;
}

function trialEndFrom(createdAt: Date | string | undefined | null) {
  if (!createdAt) return null;
  const start = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + TRIAL_DAYS * DAY_MS);
}

/**
 * Resolves the caller's access from the database, never from a cached cookie,
 * so a cancellation or expiry takes effect on the next request.
 */
export async function getBillingStatus(
  session: AppSession | null,
): Promise<BillingStatus> {
  if (!session) {
    return {
      hasAccess: false,
      reason: "sign_in",
      trialEndsAt: null,
      subscription: null,
    };
  }

  const rows = await db
    .select()
    .from(purchases)
    .where(
      and(
        eq(purchases.userId, session.ownerKey),
        eq(purchases.type, "subscription"),
        inArray(purchases.status, [...ACTIVE_SUBSCRIPTION_STATUSES]),
      ),
    )
    .orderBy(desc(purchases.createdAt))
    .limit(1);

  const active = rows[0] ?? null;
  if (active) {
    const end = active.currentEnd ? new Date(active.currentEnd) : null;
    // A cancelled plan that has reached its end no longer grants access.
    if (!end || end.getTime() > Date.now()) {
      return {
        hasAccess: true,
        reason: "subscribed",
        trialEndsAt: null,
        subscription: active,
      };
    }
  }

  const trialEndsAt = trialEndFrom(session.user.createdAt);
  if (trialEndsAt && trialEndsAt.getTime() > Date.now()) {
    return {
      hasAccess: true,
      reason: "trial",
      trialEndsAt,
      subscription: null,
    };
  }

  return {
    hasAccess: false,
    reason: "expired",
    trialEndsAt,
    subscription: null,
  };
}

/** Payment history for the plan page, newest first. */
export async function listPurchases(ownerKey: string) {
  return db
    .select()
    .from(purchases)
    .where(eq(purchases.userId, ownerKey))
    .orderBy(desc(purchases.createdAt));
}
