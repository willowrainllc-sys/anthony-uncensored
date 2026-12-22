import "server-only";
import Stripe from "stripe";

let cached: Stripe | null = null;

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (!cached) {
    cached = new Stripe(key, { maxNetworkRetries: 2 });
  }
  return cached;
}

/**
 * Finds the recurring price for the Pro plan, creating the product and price
 * on first use so the account only needs API keys, not pre-made price IDs.
 * Lookup keys make this idempotent across restarts and deployments.
 */
export async function getOrCreatePriceId(
  stripe: Stripe,
  lookupKey: string,
  amount: number,
  currency: string,
  productName: string,
): Promise<string> {
  const existing = await stripe.prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  if (existing.data[0]) return existing.data[0].id;

  const product = await stripe.products.create({ name: productName });
  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: amount,
    currency,
    recurring: { interval: "month" },
    lookup_key: lookupKey,
  });
  return price.id;
}
