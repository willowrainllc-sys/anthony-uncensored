import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { resolveSession } from "@/lib/session";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";
import { GoogleSignInButton } from "@/components/google-sign-in";
import { getBillingStatus, PLAN, formatPrice } from "@/lib/billing";
import { ThemeToggle } from "@/components/theme-toggle";
import { SettingsPanel } from "@/components/settings-panel";
import { AvatarPickerSection } from "@/components/avatar-picker";

export const metadata: Metadata = {
  title: "Account",
  description: `Manage your ${SITE.name} account and saved chats.`,
  robots: { index: false, follow: true },
};

export default async function AccountPage() {
  const session = await resolveSession(await headers());
  const billing = session ? await getBillingStatus(session) : null;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-background px-4 py-10 text-foreground">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(45rem_30rem_at_50%_8%,rgba(53,163,255,0.22),transparent_70%)]"
      />
      <div className="relative z-10 w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <BrandLockup className="text-lg" />
          <ThemeToggle compact />
        </div>
        <div className="glass-panel neon-frame rounded-2xl p-6">
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          {session ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Signed in as{" "}
                <span className="font-medium text-foreground">
                  {session.user.name}
                </span>
              </p>
              {session.user.email ? (
                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  {session.user.email}
                </p>
              ) : null}
              <div className="mt-6 grid gap-2">
                <Link
                  href="/billing"
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-border bg-card/60 px-4 text-sm font-semibold text-foreground transition-colors hover:border-brand/50"
                >
                  <span>{PLAN.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {billing?.reason === "subscribed"
                      ? "Active"
                      : billing?.reason === "trial"
                        ? "Free · 10 chats + 15 images/day"
                        : `${formatPrice(PLAN.amount, PLAN.currency)} / month`}
                  </span>
                </Link>
                <Link href="/connectors" className="flex min-h-11 w-full items-center justify-between rounded-lg border border-border bg-card/60 px-4 text-sm font-semibold text-foreground hover:border-brand/50"><span>Connectors</span><span className="text-xs font-normal text-muted-foreground">100+ tools</span></Link>
                <Link href="/?terminal=1" className="flex min-h-11 w-full items-center justify-between rounded-lg border border-border bg-card/60 px-4 text-sm font-semibold text-foreground hover:border-brand/50"><span>Terminal / PowerShell</span><span className="text-xs font-normal text-muted-foreground">Live</span></Link>
                <Link
                  href="/"
                  className="brand-btn flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold"
                >
                  Go to chat
                </Link>
                <form action="/api/account/signout" method="post">
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center justify-center rounded-lg border border-border bg-card/60 px-4 text-sm font-semibold text-foreground transition-colors hover:border-brand/50"
                  >
                    Sign out
                  </button>
                </form>
              </div>
              <AvatarPickerSection />
              <SettingsPanel />
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Sign in to save your chats and pick them up on any device.
              </p>
              <div className="mt-6 grid gap-2">
                <GoogleSignInButton label="Continue with Google" />
                <Link
                  href="/auth/sign-in"
                  className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-card/60 px-4 text-sm font-semibold text-foreground transition-colors hover:border-brand/50"
                >
                  Sign in with email
                </Link>
              </div>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <span className="px-2">·</span>
          <Link href="/terms" className="hover:text-foreground">
            Terms
          </Link>
        </p>
      </div>
    </div>
  );
}
