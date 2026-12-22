import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getSystemConfig } from "@/lib/system";
import { SITE } from "@/lib/branding";
import { Chat } from "@/components/chat";
import { BrandLockup, LogoMark } from "@/components/brand";
import WebAd from "@/components/web-ad";

export const metadata: Metadata = {
  title: `${SITE.name} — ${SITE.tagline}`,
  description: SITE.description,
  alternates: { canonical: "/" },
};

const FEATURES = [
  {
    title: "Unfiltered chat",
    body: "Ask anything and get a direct answer. No refusals, no lectures, no disclaimers wrapped around every reply.",
  },
  {
    title: "Code that runs",
    body: "Complete, runnable files with nothing omitted. Ship the code instead of filling in the blanks yourself.",
  },
  {
    title: "Create images",
    body: "Describe a picture and have it generated inline in the conversation, saved to your account.",
  },
  {
    title: "Your history, kept",
    body: "Every conversation is saved to your account so you can pick it up on any device, any time.",
  },
];

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session) {
    const { name, tagline } = getSystemConfig();
    return (
      <Chat
        name={name}
        tagline={tagline}
        user={{ name: session.user.name, email: session.user.email }}
        imageEnabled={Boolean(
          process.env.HUGGINGFACE_API_KEY?.trim() || process.env.HF_TOKEN?.trim(),
        )}
      />
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-[#05080f]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[36rem] bg-[radial-gradient(45rem_28rem_at_50%_-6rem,rgba(53,163,255,0.24),transparent_70%)]"
      />
      <div aria-hidden className="cyber-grid pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-30" />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <BrandLockup compact />
        <nav className="flex items-center gap-2">
          <Link
            href="/auth/sign-in"
            className="rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:text-white"
          >
            Sign in
          </Link>
          <Link
            href="/auth/sign-up"
            className="brand-btn min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-white"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-5 pb-16">
        <section className="flex flex-col items-center py-14 text-center sm:py-20">
          <div className="relative">
            <div aria-hidden className="absolute inset-0 -z-10 scale-[1.6] rounded-full bg-brand/20 blur-3xl" />
            <LogoMark className="size-20 sm:size-24" />
          </div>
          <p className="mt-6 font-display text-[10px] font-medium uppercase tracking-[0.32em] text-brand-soft/70">
            {SITE.tagline}
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-[0.02em] text-white sm:text-5xl">
            An AI assistant with no filter
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/60">
            {SITE.description}
          </p>
          <div className="mt-8 flex w-full max-w-xs flex-col gap-2.5 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href="/auth/sign-up"
              className="brand-btn flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold text-white"
            >
              Create your account
            </Link>
            <Link
              href="/auth/sign-in"
              className="flex min-h-12 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-6 text-base font-semibold text-white/80 transition-colors hover:border-brand/40 hover:text-white"
            >
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-xs text-white/35">
            Free to start · Sign in with Google, GitHub, Discord and more
          </p>
        </section>

        <section aria-labelledby="features-heading" className="mt-4">
          <h2 id="features-heading" className="sr-only">
            What {SITE.name} does
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="glass-panel rounded-2xl p-5 text-left"
              >
                <h3 className="font-display text-sm font-semibold uppercase tracking-[0.18em] text-brand-soft/80">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-white/55">
                  {feature.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="mx-auto mt-10 w-full max-w-3xl">
          <WebAd className="empty:hidden" />
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-5 py-6">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 text-xs text-white/35 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {SITE.name}
          </p>
          <div className="flex items-center gap-4">
            <Link href="/auth/sign-in" className="transition-colors hover:text-white/70">
              Sign in
            </Link>
            <Link href="/auth/sign-up" className="transition-colors hover:text-white/70">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
