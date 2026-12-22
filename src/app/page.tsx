import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { resolveSession } from "@/lib/session";
import { getBillingStatus } from "@/lib/billing";
import { getSystemConfig } from "@/lib/system";
import { SITE } from "@/lib/branding";
import { Chat } from "@/components/chat";
import { BrandLockup, LogoMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import WebAd from "@/components/web-ad";

export const metadata: Metadata = {
  title: `${SITE.name} — ${SITE.tagline}`,
  description: SITE.description,
  alternates: { canonical: "/" },
};

export default async function Home() {
  const session = await resolveSession(await headers());

  if (session) {
    const { name, tagline } = getSystemConfig();
    const billing = await getBillingStatus(session);
    const planLabel =
      billing.reason === "subscribed"
        ? "Anthony Pro"
        : billing.reason === "trial" && billing.trialEndsAt
          ? `Free trial · ${Math.max(
              1,
              Math.ceil((billing.trialEndsAt.getTime() - Date.now()) / 86_400_000),
            )} day(s) left`
          : null;
    return (
      <Chat
        name={name}
        tagline={tagline}
        user={{ name: session.user.name, email: session.user.email }}
        imageEnabled={Boolean(
          process.env.HUGGINGFACE_API_KEY?.trim() || process.env.HF_TOKEN?.trim(),
        )}
        hasAccess={billing.hasAccess}
        planLabel={planLabel}
      />
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[36rem] bg-[radial-gradient(45rem_28rem_at_50%_-6rem,rgba(53,163,255,0.22),transparent_70%)]"
      />
      <div aria-hidden className="cyber-grid pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-20" />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <BrandLockup compact />
        <ThemeToggle compact />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 pb-12 pt-6">
        <section className="flex w-full flex-col items-center py-8 text-center sm:py-14">
          <div className="relative">
            <div aria-hidden className="absolute inset-0 -z-10 scale-[1.6] rounded-full bg-brand/20 blur-3xl" />
            <LogoMark className="size-20 sm:size-24" />
          </div>
          <p className="mt-6 font-display text-[10px] font-medium uppercase tracking-[0.32em] text-brand-soft/80">
            {SITE.tagline}
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-[0.02em] text-foreground sm:text-5xl">
            An AI assistant with no filter
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            {SITE.description}
          </p>
          <div className="mt-8 flex w-full max-w-xs flex-col gap-2.5 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href="/auth/sign-up"
              className="brand-btn flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold"
            >
              Create your account
            </Link>
            <Link
              href="/auth/sign-in"
              className="flex min-h-12 items-center justify-center rounded-xl border border-border bg-card/60 px-6 text-base font-semibold text-foreground transition-colors hover:border-brand/50"
            >
              Sign in
            </Link>
          </div>
        </section>

        <div className="mx-auto mt-auto w-full max-w-3xl pt-4">
          <WebAd className="empty:hidden" />
        </div>
      </main>

      <footer className="relative z-10 border-t border-border px-5 py-6">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-3 text-xs text-muted-foreground sm:flex-row">
          <p>
            © {new Date().getFullYear()} {SITE.name}
          </p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <Link href="/auth/sign-in" className="transition-colors hover:text-foreground">
              Sign in
            </Link>
            <Link href="/auth/sign-up" className="transition-colors hover:text-foreground">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
