import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getBillingStatus } from "@/lib/billing";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function originOf(request: NextRequest) {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return request.nextUrl.origin;
}

/** Opens Stripe's hosted billing portal so the buyer can update or cancel. */
export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json({ error: "Payments aren't configured." }, { status: 503 });
  }

  const status = await getBillingStatus(session);
  const customerId = status.subscription?.customerId;
  if (!customerId) {
    return Response.json(
      { error: "No subscription to manage yet." },
      { status: 409 },
    );
  }

  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${originOf(request)}/billing`,
    });
    return Response.json({ url: portal.url });
  } catch (error) {
    const message = (error as Error).message ?? "unknown error";
    console.error("[billing] portal failed:", message);
    return Response.json(
      { error: "Could not open the billing portal." },
      { status: 502 },
    );
  }
}
