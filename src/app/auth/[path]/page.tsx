import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth, googleEnabled } from "@/lib/auth";
import { getSystemConfig } from "@/lib/system";
import { AuthForm } from "@/components/auth-form";

const MODES = ["sign-in", "sign-up", "forgot-password", "reset-password"] as const;
type Mode = (typeof MODES)[number];

function isMode(value: string): value is Mode {
  return (MODES as readonly string[]).includes(value);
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
  const session = await auth.api.getSession({ headers: await headers() });
  if (session && (path === "sign-in" || path === "sign-up")) {
    redirect("/");
  }

  return (
    <AuthForm
      mode={path}
      token={token}
      appName={getSystemConfig().name}
      emailConfigured={Boolean(process.env.RESEND_API_KEY)}
      googleEnabled={googleEnabled}
    />
  );
}
