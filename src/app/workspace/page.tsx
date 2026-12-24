import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceHub } from "@/components/workspace-hub";

export const metadata: Metadata = {
  title: `Workspace · ${SITE.name}`,
  description: `Ideas, goals, library, memory, schedules, spaces, team, browser, extensions and voice in ${SITE.name}.`,
  alternates: { canonical: "/workspace" },
};

export default function WorkspacePage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <BrandLockup compact />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/" className="flex min-h-11 items-center rounded-xl px-3 hover:bg-muted">Chat</Link>
          <Link href="/feed" className="hidden min-h-11 items-center rounded-xl px-3 hover:bg-muted sm:flex">Feed</Link>
          <Link href="/pricing" className="hidden min-h-11 items-center rounded-xl px-3 hover:bg-muted sm:flex">Pricing</Link>
          <ThemeToggle compact />
        </nav>
      </header>
      <main>
        <WorkspaceHub brand={SITE.name} />
      </main>
    </div>
  );
}
