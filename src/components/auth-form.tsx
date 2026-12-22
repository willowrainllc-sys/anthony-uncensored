"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLockup, LogoMark, Wordmark } from "@/components/brand";

type Mode = "sign-in" | "sign-up" | "forgot-password" | "reset-password";

interface AuthFormProps {
  mode: Mode;
  token?: string;
  appName: string;
  emailConfigured: boolean;
  googleEnabled: boolean;
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export function AuthForm({
  mode,
  token,
  appName,
  emailConfigured,
  googleEnabled,
}: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [splash, setSplash] = useState(mode === "sign-in");

  useEffect(() => {
    if (mode !== "sign-in") {
      setSplash(false);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = false;
    try {
      seen = sessionStorage.getItem("au-splash") === "1";
    } catch {
      seen = false;
    }
    if (reduced || seen) {
      setSplash(false);
      return;
    }
    const timer = setTimeout(() => {
      setSplash(false);
      try {
        sessionStorage.setItem("au-splash", "1");
      } catch {
        /* ignore unavailable storage */
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [mode]);

  const titles: Record<Mode, string> = {
    "sign-in": `Sign in to ${appName}`,
    "sign-up": "Create Account",
    "forgot-password": "Reset your password",
    "reset-password": "Choose a new password",
  };

  const subtitles: Record<Mode, string> = {
    "sign-in": "Welcome back. Your chats are waiting.",
    "sign-up": "Get started quickly.",
    "forgot-password": "Enter your email and we'll send a reset link.",
    "reset-password": "Pick a new password for your account.",
  };

  async function handleGoogle() {
    setError(null);
    setNotice(null);
    setGooglePending(true);
    try {
      const { error: socialError } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (socialError) throw new Error(socialError.message ?? "Could not start Google sign-in.");
    } catch (socialError) {
      const message = (socialError as Error).message;
      setError(message);
      toast.error(message);
      setGooglePending(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (
      (mode === "sign-up" || mode === "reset-password") &&
      password.length < 8
    ) {
      const message = "Password must be at least 8 characters.";
      setError(message);
      toast.error(message);
      return;
    }

    setPending(true);

    try {
      if (mode === "sign-up") {
        const { error: signUpError } = await authClient.signUp.email({
          name: name.trim() || email.split("@")[0],
          email,
          password,
        });
        if (signUpError) throw new Error(signUpError.message ?? "Could not sign up.");
        if (emailConfigured) {
          setNotice(
            "Account created. Check your email for the verification link, then sign in.",
          );
          toast.success("Account created. Verify your email to continue.");
          setPending(false);
          return;
        }
        toast.success("Account created. You're signed in.");
        router.replace("/");
        router.refresh();
        return;
      }

      if (mode === "sign-in") {
        const { error: signInError } = await authClient.signIn.email({
          email,
          password,
        });
        if (signInError) throw new Error(signInError.message ?? "Could not sign in.");
        toast.success("Signed in.");
        router.replace("/");
        router.refresh();
        return;
      }

      if (mode === "forgot-password") {
        const { error: forgotError } = await authClient.requestPasswordReset({
          email,
          redirectTo: "/auth/reset-password",
        });
        if (forgotError)
          throw new Error(forgotError.message ?? "Could not send the reset email.");
        if (!emailConfigured) {
          setNotice(
            "Email delivery isn't set up on this deployment yet, so no message can arrive. Add a RESEND_API_KEY and EMAIL_FROM to enable reset emails.",
          );
          setPending(false);
          return;
        }
        setNotice("If that email has an account, a reset link is on its way.");
        toast.success("Reset link sent.");
        setPending(false);
        return;
      }

      if (mode === "reset-password") {
        if (!token) throw new Error("This reset link is missing its token.");
        const { error: resetError } = await authClient.resetPassword({
          newPassword: password,
          token,
        });
        if (resetError)
          throw new Error(resetError.message ?? "Could not reset the password.");
        toast.success("Password updated. Sign in with your new password.");
        router.replace("/auth/sign-in");
        return;
      }
    } catch (submitError) {
      const message = (submitError as Error).message;
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-[#05080f] px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-10">
      <video
        className="absolute inset-0 size-full object-cover opacity-45 [filter:grayscale(1)_brightness(0.6)] motion-reduce:hidden"
        src="/auth-bg.mp4"
        poster="/auth-bg.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
      />
      <div
        aria-hidden
        className="absolute inset-0 hidden bg-[url('/auth-bg.jpg')] bg-cover bg-center opacity-40 motion-reduce:block"
      />
      <div aria-hidden className="absolute inset-0 bg-[#05080f]/70" />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(45rem_30rem_at_50%_8%,rgba(53,163,255,0.22),transparent_70%)]"
      />
      <div
        aria-hidden
        className="cyber-grid absolute inset-x-0 bottom-0 h-2/3 opacity-50"
      />
      <div
        aria-hidden
        className="absolute -top-32 left-1/2 size-[30rem] -translate-x-1/2 rounded-full bg-brand/10 blur-3xl"
      />

      {splash ? (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[#05080f]">
          <div className="relative">
            <div
              aria-hidden
              className="absolute inset-0 -z-10 scale-150 rounded-full bg-brand/25 blur-3xl"
            />
            <LogoMark className="size-28" />
          </div>
          <Wordmark className="text-2xl" />
          <p className="flex items-center gap-1.5 font-display text-[10px] font-medium uppercase tracking-[0.28em] text-brand-soft/70">
            <span className="inline-block size-1.5 rounded-full bg-brand shadow-[0_0_8px_2px_rgba(53,163,255,0.6)]" />
            Powered by DeepSeek 4.1 Flash
          </p>
          <div
            className="mt-2 size-9 animate-spin rounded-full border-2 border-brand/20 border-t-brand"
            aria-hidden
          />
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-brand-soft/60">
            Think Deeper… Ask Freely…
          </p>
        </div>
      ) : null}

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center">
        <BrandLockup className="text-lg" />
        <p className="mt-4 flex items-center gap-1.5 font-display text-[10px] font-medium uppercase tracking-[0.28em] text-brand-soft/70">
          <span className="inline-block size-1.5 rounded-full bg-brand shadow-[0_0_8px_2px_rgba(53,163,255,0.6)]" />
          Powered by DeepSeek 4.1 Flash
        </p>

        <div className="glass-panel neon-frame mt-6 w-full rounded-2xl p-5 text-white sm:p-6">
        <div className="mb-6 space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight sm:text-lg">
            {titles[mode]}
          </h1>
          <p className="text-sm text-white/55">{subtitles[mode]}</p>
        </div>

        {googleEnabled && (mode === "sign-in" || mode === "sign-up") ? (
          <div className="mb-5 space-y-4">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={googlePending || pending}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-md bg-white text-base font-semibold text-neutral-800 shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-60"
            >
              {googlePending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <GoogleIcon className="size-5" />
              )}
              {googlePending ? "Redirecting…" : "Continue with Google"}
            </button>
            <div className="flex items-center gap-3" aria-hidden>
              <span className="h-px flex-1 bg-white/10" />
              <span className="font-display text-[10px] uppercase tracking-[0.2em] text-white/40">
                or
              </span>
              <span className="h-px flex-1 bg-white/10" />
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "sign-up" ? (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                className="h-12 border-white/10 bg-white/[0.04] text-base text-white placeholder:text-white/30 focus-visible:border-brand/70 focus-visible:ring-brand/25"
              />
            </div>
          ) : null}

          {mode !== "reset-password" ? (
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="h-12 border-white/10 bg-white/[0.04] text-base text-white placeholder:text-white/30 focus-visible:border-brand/70 focus-visible:ring-brand/25"
              />
            </div>
          ) : null}

          {mode === "sign-in" || mode === "sign-up" || mode === "reset-password" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {mode === "sign-in" ? (
                  <Link
                    href="/auth/forgot-password"
                    className="text-xs text-brand-soft/70 transition-colors hover:text-brand-soft"
                  >
                    Forgot?
                  </Link>
                ) : null}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "sign-in" ? "current-password" : "new-password"
                  }
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="h-12 border-white/10 bg-white/[0.04] pr-12 text-base text-white placeholder:text-white/30 focus-visible:border-brand/70 focus-visible:ring-brand/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-white/50 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-sm text-muted-foreground">
              {notice}
            </p>
          ) : null}

          <Button type="submit" className="brand-btn h-12 w-full text-base font-semibold" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {pending
              ? "Working…"
              : mode === "sign-in"
                ? "Sign in"
                : mode === "sign-up"
                  ? "Create Account"
                  : mode === "forgot-password"
                    ? "Send reset link"
                    : "Update password"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-white/55">
          {mode === "sign-in" ? (
            <>
              No account?{" "}
              <Link href="/auth/sign-up" className="font-medium text-brand-soft hover:underline">
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/auth/sign-in" className="font-medium text-brand-soft hover:underline">
                Sign in
              </Link>
            </>
          )}
        </p>
        </div>
      </div>
    </div>
  );
}
