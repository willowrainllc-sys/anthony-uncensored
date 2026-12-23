import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { isDatabaseConfigured } from "./db-url";
import { purchases, type Purchase } from "./billing-schema";
import type { AppSession } from "./session";
import { SITE } from "./branding";
import { isAdminSession } from "./admin-allowlist";

// Locked model, both apps only: NO trial, no card upfront.
// Free = 10 chats + 5 images/day; Pro = $15.00/month unlimited.
// Do not add trial_period_days to Checkout or to either Stripe price.
/** @deprecated No trial exists; kept at 0 for any legacy importer. */
export const TRIAL_DAYS = 0;

/** The single paid plan. Prices are in the provider's smallest unit (US cents). */
const isFreechat = SITE.name.startsWith("Freechat");
export const PLAN = {
  id: "pro-monthly",
  name: `${SITE.shortName} Pro`,
  amount: 1500,
  currency: "USD",
  interval: "month" as const,
  lookupKey: isFreechat ? "freechat_pro_monthly_usd_v2" : "anthony_pro_monthly_usd_v2",
  priceId: process.env.STRIPE_PRICE_ID?.trim() || (isFreechat ? "price_1UpYLPGnDq04kF97yFguafti" : "price_1UpYLNGnDq04kF97bquqIZ51"),
  blurb: "Unlimited chat and code, plus image generation.",
  terms: "Free: 10 chats/day + 5 images/day, resets midnight your timezone. Pro: $15.00/month unlimited, no trial, cancel anytime.",
};

export const ACTIVE_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
] as const;

export function isBillingConfigured() {
  // Subscribe works two ways: full Checkout when the secret key is seated,
  // or the hosted Stripe Payment Link (created via Stripe MCP/API) when it
  // is not. The webhook secret alone verifies payment-link purchases.
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim() ||
      process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_URL?.trim(),
  );
}

export function paymentLinkUrl() {
  return process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_URL?.trim() || null;
}

export function formatPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount / 100);
}

export type AccessReason = "admin" | "subscribed" | "trial" | "expired" | "sign_in";

/** Admin-allowlisted and subscribed users are unlimited (no quota wall). */
export function isUnlimitedAccess(status: BillingStatus): boolean {
  return status.reason === "admin" || status.reason === "subscribed";
}

export interface BillingStatus {
  /** Full access to chat, code and images. */
  hasAccess: boolean;
  reason: AccessReason;
  trialEndsAt: Date | null;
  subscription: Purchase | null;
  /** True when the subscription store could not be reached. */
  degraded?: boolean;
}

/**
 * Billing store unreachable: fall back to the FREE plan, never unlimited.
 * Chat/generate enforce the 10-chat / 5-image daily quota for every reason
 * except "subscribed"/"admin", so degraded mode grants no paid access.
 * (Reason "trial" is the legacy internal name for the free plan; there is
 * no trial period and trialEndsAt is always null.)
 */
function degradedStatus(_session: AppSession): BillingStatus {
  return {
    hasAccess: true,
    reason: "trial",
    trialEndsAt: null,
    subscription: null,
    degraded: true,
  };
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

  // Admin allowlist (Anthony's Gmails on file, Selena/Lily via env once
  // confirmed): unlimited out the gate, before any database/subscription
  // check, on both Anthony and Freechat deployments.
  if (isAdminSession(session)) {
    return {
      hasAccess: true,
      reason: "admin",
      trialEndsAt: null,
      subscription: null,
    };
  }

  if (!isDatabaseConfigured()) return degradedStatus(session);

  let rows: Purchase[];
  try {
    rows = await db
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
  } catch (error) {
    console.error(
      "[billing] could not read subscription status:",
      (error as Error).message,
    );
    return degradedStatus(session);
  }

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

  return { hasAccess: true, reason: "trial", trialEndsAt: null, subscription: null };
}

/** Payment history for the plan page, newest first. */
export async function listPurchases(ownerKey: string) {
  if (!isDatabaseConfigured()) return [];
  try {
    return await db
      .select()
      .from(purchases)
      .where(eq(purchases.userId, ownerKey))
      .orderBy(desc(purchases.createdAt));
  } catch (error) {
    console.error(
      "[billing] could not read payment history:",
      (error as Error).message,
    );
    return [];
  }
}
