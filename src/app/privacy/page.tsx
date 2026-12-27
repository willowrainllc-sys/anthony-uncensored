import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${SITE.name} handles your account, chats and data.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "December 25, 2026";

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
              Supabase (authentication and database for the web app), Vercel
              (hosting), and the model providers that generate responses. Images you create may
              be stored in Supabase Storage and served from a public URL.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">
              Public connector (MCP) tools
            </h2>
            <p className="mt-2">
              We also offer free connector tools over MCP (Model Context
              Protocol) that other assistants can call. Read tools require
              no account and no authentication and do not create an account
              profile. Write tools (task, message, share, browser, code,
              deploy, connector action) are Allow/Deny only, never Ask
              except money/credit: signed-in owner non-money writes are
              Allow and run autonomously when a backend is seated
              (otherwise backend_not_seated, nothing executed);
              unauthenticated non-money writes are Deny, execute
              nothing, and are not stored; money/credit only is Ask and
              a signed-in call stores a pending proposal
              (title/summary/details you send) in memory for up to 7
              days so the owner can approve or deny it in-app;
              secrets/passwords/OTP/seed phrases/biometrics are Deny,
              human-only. The connector receives only what is sent to a
              tool: your prompt and any context you include, a public
              URL you ask it to read, date details, job/quote scope
              details, image-prompt details, or a write action. That
              input is processed only to answer the tool call, run an
              Allowed action, or record a money-Ask proposal.
            </p>
            <p className="mt-2">
              For the ask tool, your prompt and context are sent to a
              own-host-only third-party model provider to generate the answer,
              and the answering model is disclosed in the reply. Those
              providers process the prompt under their own terms and privacy
              policies. Do not send secrets, passwords, payment details, or
              other sensitive personal information to any connector tool.
            </p>
            <p className="mt-2">
              The connector is hosted on Vercel. Your IP address is processed
              in memory for rate limiting and abuse prevention, and
              server/hosting logs may be kept for security and operations.
              We do not sell personal information received through the
              connector. For privacy or deletion requests about connector
              data, email willow.rain.llc@gmail.com.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Cookies and advertising</h2>
            <p className="mt-2">
              We use a small number of essential, HTTP-only cookies to keep you
              signed in. This site also uses Google AdSense to show ads.
              Third-party vendors, including Google, use cookies to serve ads
              based on your prior visits to this and other websites.
              Google&apos;s use of advertising cookies enables it and its
              partners to serve ads based on your visit to this site and/or
              other sites on the Internet. You may opt out of personalized
              advertising by visiting Google Ads Settings
              (adssettings.google.com), and you can opt out of some
              third-party vendors&apos; use of cookies for personalized
              advertising at aboutads.info/choices. We do not sell your
              personal information, and your chats are not used to target ads.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Your choices</h2>
            <p className="mt-2">
              You can delete individual chats from the sidebar at any time. To
              delete your account and all associated data, email
              willow.rain.llc@gmail.com and we will remove it.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-foreground">Contact</h2>
            <p className="mt-2">
              Questions about privacy, or a deletion request? Email
              willow.rain.llc@gmail.com.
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
