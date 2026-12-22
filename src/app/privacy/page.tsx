import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${SITE.name} handles your account, chats and data.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "December 22, 2026";

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/" aria-label={`${SITE.name} home`}>
          <BrandLockup compact />
        </Link>
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          Back to app
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl px-5 pb-20">
        <h1 className="font-display text-3xl font-bold tracking-tight">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {UPDATED}</p>

        <div className="mt-8 space-y-7 text-sm leading-relaxed text-muted-foreground">
          <section>
            <h2 className="text-base font-semibold text-foreground">What we collect</h2>
            <p className="mt-2">
              When you create an account we store your name, email address and a
              hashed password, or — if you sign in with Google — the name and
              email Google shares with us. We also store the conversations you
              have with {SITE.name} so you can return to them on any device.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">How we use it</h2>
            <p className="mt-2">
              Your data is used to authenticate you, save and restore your chats,
              and deliver the responses you ask for. We do not sell your personal
              information. We do not use your conversations to train models.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Service providers</h2>
            <p className="mt-2">
              We rely on a small number of processors to run the service:
              Supabase (authentication and database), our hosting provider, and
              the model provider that generates responses. Images you create may
              be stored in Supabase Storage and served from a public URL.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Cookies</h2>
            <p className="mt-2">
              We use a small number of essential, HTTP-only cookies to keep you
              signed in. We do not use advertising or cross-site tracking cookies.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Your choices</h2>
            <p className="mt-2">
              You can delete individual chats from the sidebar at any time. To
              delete your account and all associated data, email us and we will
              remove it.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Contact</h2>
            <p className="mt-2">
              Questions about privacy? Reach us through the contact details on
              our main site.
            </p>
          </section>
        </div>

        <p className="mt-10 text-xs text-muted-foreground">
          See also our{" "}
          <Link href="/terms" className="text-brand-soft hover:underline">
            Terms of Service
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
