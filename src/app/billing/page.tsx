import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSession } from "@/lib/session";
import {
  PLAN,
  TRIAL_DAYS,
  formatPrice,
  getBillingStatus,
  isBillingConfigured,
  listPurchases,
} from "@/lib/billing";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { BillingActions } from "@/components/billing-actions";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Plan & billing",
  description: `Manage your ${SITE.name} subscription.`,
  robots: { index: false, follow: false },
};

function fmtDate(value: Date | string | null) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; session_id?: string }>;
}) {
  const session = await resolveSession(await headers());
  if (!session) {
    redirect("/auth/sign-in");
  }
  const { status: queryStatus } = await searchParams;

  const billing = await getBillingStatus(session);
  const history = await listPurchases(session.ownerKey);
  const configured = isBillingConfigured();

  const price = formatPrice(PLAN.amount, PLAN.currency);
  const trialEnds = fmtDate(billing.trialEndsAt);
  const nextCharge = fmtDate(billing.subscription?.currentEnd ?? null);

  return (
    <div className="relative flex min-h-dvh flex-col items-center overflow-x-hidden bg-background px-4 py-10 text-foreground">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(45rem_30rem_at_50%_6%,rgba(53,163,255,0.18),transparent_70%)]"
      />
      <div className="relative z-10 w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <BrandLockup className="text-lg" />
          <ThemeToggle compact />
        </div>

        <div className="glass-panel neon-frame rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-semibold tracking-tight">Plan &amp; billing</h1>
            {billing.reason === "subscribed" ? (
              <Badge>Pro</Badge>
            ) : billing.reason === "trial" ? (
              <Badge variant="secondary">Free trial</Badge>
            ) : (
              <Badge variant="outline">Trial ended</Badge>
            )}
          </div>

          {billing.reason === "subscribed" ? (
            <p className="mt-3 text-sm text-muted-foreground">
              You&apos;re on <span className="font-medium text-foreground">{PLAN.name}</span>{" "}
              — {price} / month.
              {nextCharge ? <> Next charge on {nextCharge}.</> : null}
            </p>
          ) : billing.reason === "trial" ? (
            <p className="mt-3 text-sm text-muted-foreground">
              You have full access through your {TRIAL_DAYS}-day free trial
              {trialEnds ? <> (ends {trialEnds})</> : null}. Card required to subscribe; cancel anytime during the trial for no charge, then it auto-renews at {price}/month.
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Your free trial has ended. Subscribe to keep unlimited chat, code
              and image generation.
            </p>
          )}

          <div className="mt-6 rounded-xl border border-brand/25 bg-brand/[0.06] p-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="font-medium">{PLAN.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{PLAN.blurb}</p>
                <p className="mt-1 text-xs text-muted-foreground">{PLAN.terms}</p>
              </div>
              <p className="whitespace-nowrap font-display text-lg font-semibold tabular-nums">
                {price}
                <span className="text-xs font-normal text-muted-foreground">
                  {" "}
                  / month
                </span>
              </p>
            </div>
            <BillingActions
              configured={configured}
              subscribed={billing.reason === "subscribed"}
            />
          </div>

          {queryStatus === "cancelled" ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Checkout cancelled — no charge was made.
            </p>
          ) : null}

          {!configured ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Payments aren&apos;t configured on this deployment yet.
            </p>
          ) : null}
        </div>

        {history.length > 0 ? (
          <div className="mt-6 rounded-2xl border border-border bg-card/50 p-5">
            <h2 className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              History
            </h2>
            <ul className="mt-3 divide-y divide-border text-sm">
              {history.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{row.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(row.createdAt) ?? ""} · {row.status}
                    </p>
                  </div>
                  <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {formatPrice(row.amount, row.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6 text-center text-sm">
          <Link href="/" className="text-brand hover:underline">
            Back to chat
          </Link>
        </div>
      </div>
    </div>
  );
}
