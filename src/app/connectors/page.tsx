import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { resolveSession } from "@/lib/session";
import { SITE } from "@/lib/branding";
import { BrandLockup } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConnectorsDashboard } from "@/components/connectors-dashboard";

export const metadata = { title: "Connectors", robots: { index: false, follow: false } };

export default async function ConnectorsPage() {
  const session = await resolveSession(await headers());
  if (!session) redirect("/auth/sign-in");
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-4">
        <BrandLockup className="text-lg" />
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm text-brand hover:underline">Back to chat</Link>
          <ThemeToggle compact />
        </div>
      </header>
      <p className="sr-only">{SITE.name} connectors</p>
      <ConnectorsDashboard />
    </div>
  );
}
