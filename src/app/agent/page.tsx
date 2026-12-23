import type { Metadata } from "next";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";
import { AgentProfile } from "@/components/agent-profile";

export const metadata: Metadata = {
  title: `Agent · ${SITE.name}`,
  description: `Your ${SITE.name} agent profile: online status, approvals, browser preview, identity and agent email with delegate/forward controls.`,
};

export default function AgentPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <a href="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">
        ← Back to chat
      </a>
      <BrandLockup compact className="mb-2 text-sm" />
      <AgentProfile />
    </main>
  );
}
