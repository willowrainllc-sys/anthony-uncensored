import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { resolveSession } from "@/lib/session";
import { getEnabledProviders } from "@/lib/providers";
import { SITE } from "@/lib/branding";
import { AuthForm } from "@/components/auth-form";
import { isSupabaseAuthConfigured } from "@/lib/supabase-auth";

const MODES = ["sign-in", "sign-up", "forgot-password", "reset-password"] as const;
type Mode = (typeof MODES)[number];

function isMode(value: string): value is Mode {
  return (MODES as readonly string[]).includes(value);
}

const MODE_TITLES: Record<Mode, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create account",
  "forgot-password": "Reset password",
  "reset-password": "Choose a new password",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string }>;
}): Promise<Metadata> {
  const { path } = await params;
  if (!isMode(path)) return {};
  const appName = SITE.name;
  const title = MODE_TITLES[path];
  return {
    title,
    description: `${title} to ${appName} — uncensored AI chat, code and image tools.`,
    alternates: { canonical: `/${path}` },
    openGraph: { title: `${title} · ${appName}`, url: `/${path}` },
    twitter: { title: `${title} · ${appName}` },
    // Auth screens shouldn't be indexed; they'd otherwise compete with the
    // public landing page for the brand name.
    robots: { index: false, follow: true },
  };
}

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ path: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { path } = await params;
  if (!isMode(path)) notFound();

  const { token } = await searchParams;
  const session = await resolveSession(await headers());
  if (session && (path === "sign-in" || path === "sign-up")) {
    redirect("/");
  }

  return (
    <AuthForm
      mode={path}
      token={token}
      appName={SITE.name}
      emailConfigured={Boolean(process.env.RESEND_API_KEY)}
      providers={getEnabledProviders()}
      supabaseGoogle={isSupabaseAuthConfigured()}
    />
  );
}
