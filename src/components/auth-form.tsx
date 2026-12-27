"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";

type Mode = "sign-in" | "sign-up" | "forgot-password" | "reset-password";

type SocialProviderId =
  | "google"
  | "github"
  | "discord"
  | "facebook"
  | "microsoft"
  | "apple";

interface AuthFormProps {
  mode: Mode;
  token?: string;
  appName: string;
  emailConfigured: boolean;
  providers: SocialProviderId[];
  supabaseGoogle?: boolean;
}

const PROVIDER_LABELS: Record<SocialProviderId, string> = {
  google: "Google",
  github: "GitHub",
  discord: "Discord",
  facebook: "Facebook",
  microsoft: "Microsoft",
  apple: "Apple",
};

function ProviderIcon({
  provider,
  className,
}: {
  provider: SocialProviderId;
  className?: string;
}) {
  switch (provider) {
    case "google":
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
    case "github":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={className}>
          <path
            fill="#181717"
            d="M12 .5C5.73.5.5 5.73.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.26 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z"
          />
        </svg>
      );
    case "discord":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={className}>
          <path
            fill="#5865F2"
            d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.3 18.3 0 0 0-5.48 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04c-1.71.3-3.35.81-4.89 1.52a.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .09-.03c.46-.63.87-1.29 1.22-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01 14.2 14.2 0 0 0 12.06 0 .07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.11c.36.7.77 1.36 1.22 1.99a.08.08 0 0 0 .09.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.67-3.56-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.95-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z"
          />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={className}>
          <path
            fill="#1877F2"
            d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12Z"
          />
        </svg>
      );
    case "microsoft":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={className}>
          <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
          <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
          <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
          <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
        </svg>
      );
    case "apple":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={className}>
          <path
            fill="#000000"
            d="M16.36 12.72c-.02-2.36 1.93-3.49 2.02-3.55-1.1-1.61-2.82-1.83-3.43-1.86-1.46-.15-2.85.86-3.59.86-.74 0-1.88-.84-3.09-.82-1.59.02-3.06.92-3.88 2.35-1.65 2.87-.42 7.12 1.19 9.45.79 1.14 1.73 2.42 2.96 2.37 1.19-.05 1.64-.77 3.08-.77 1.43 0 1.84.77 3.1.75 1.28-.02 2.09-1.16 2.87-2.31.9-1.32 1.28-2.6 1.3-2.66-.03-.01-2.5-.96-2.53-3.81ZM14.05 5.87c.65-.79 1.09-1.89.97-2.99-.94.04-2.08.63-2.76 1.42-.6.7-1.13 1.82-.99 2.89 1.05.08 2.13-.53 2.78-1.32Z"
          />
        </svg>
      );
  }
}

const PROVIDER_BUTTON_STYLES: Record<SocialProviderId, string> = {
  google:
    "bg-white text-neutral-800 hover:bg-neutral-100",
  github:
    "bg-[#181717] text-white hover:bg-[#2a2a2a]",
  discord:
    "bg-[#5865F2] text-white hover:bg-[#4a55d4]",
  facebook:
    "bg-[#1877F2] text-white hover:bg-[#1466d6]",
  microsoft:
    "bg-white text-neutral-800 hover:bg-neutral-100",
  apple:
    "bg-white text-black hover:bg-neutral-100",
};

export function AuthForm({
  mode,
  token,
  appName,
  emailConfigured,
  providers,
  supabaseGoogle = false,
}: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<
    SocialProviderId | "supabase-google" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [splash, setSplash] = useState(mode === "sign-in");
  const rootRef = useRef<HTMLDivElement>(null);

  // LOGIN-CLONE-2: pick day/night + desktop/mobile background loop.
  // Reduced-motion / slow network gets the poster only. Visual only.
  useEffect(() => {
    const root = rootRef.current;
    const video = root?.querySelector<HTMLVideoElement>(".lc-bg");
    if (!root || !video) return;
    const pick = () => {
      const day = !document.documentElement.classList.contains("dark");
      const mobile = window.matchMedia("(max-width:1100px)").matches;
      // Shared repo: freechat-bg routes are seated; anthony-bg assets are
      // externalize-pending, so Anthony uses the repo-seated /auth-bg loop.
      const isFreeChat = root.getAttribute("data-app") === "freechat";
      const stem = isFreeChat ? `/freechat-bg${mobile ? "-mobile" : ""}` : "/auth-bg";
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      const slow = Boolean(conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? ""));
      video.poster = isFreeChat ? `${stem}-poster.jpg` : "/auth-bg.jpg";
      if (reduced || slow) {
        video.removeAttribute("autoplay");
        video.pause();
        video.removeAttribute("src");
        video.load();
        return;
      }
      const src = `${stem}.mp4`;
      if (video.getAttribute("src") !== src) {
        video.src = src;
        video.load();
      }
      video.play().catch(() => {});
    };
    pick();
    const mq = window.matchMedia("(max-width:1100px)");
    mq.addEventListener?.("change", pick);
    const observer = new MutationObserver(pick);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { mq.removeEventListener?.("change", pick); observer.disconnect(); };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawError = params.get("error");
    if (!rawError) return;
    const known: Record<string, string> = {
      supabase:
        "Google sign-in is not configured on this deployment yet. Use email and password instead.",
      missing_code: "Google did not return a sign-in code. Please try again.",
      expired: "That sign-in attempt expired. Please try again.",
      exchange_failed:
        "Google sign-in could not be completed. Please try again or use email and password.",
    };
    setError(known[rawError] ?? rawError.replace(/_/g, " "));
  }, []);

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
    "sign-in": appName,
    "sign-up": appName,
    "forgot-password": "Reset your password",
    "reset-password": "Choose a new password",
  };

  const subtitles: Record<Mode, string> = {
    "sign-in": "Sign in to continue. Your chats are waiting.",
    "sign-up": "Create your account to get started.",
    "forgot-password": "Enter your email and we'll send a reset link.",
    "reset-password": "Pick a new password for your account.",
  };

  function handleSupabaseGoogle() {
    setError(null);
    setNotice(null);
    setPendingProvider("supabase-google");
    window.location.href = "/account/start";
  }

  async function handleProvider(provider: SocialProviderId) {
    setError(null);
    setNotice(null);
    setPendingProvider(provider);
    try {
      const { error: socialError } = await authClient.signIn.social({
        provider,
        callbackURL: "/",
      });
      if (socialError)
        throw new Error(
          socialError.message ?? `Could not start ${PROVIDER_LABELS[provider]} sign-in.`,
        );
    } catch (socialError) {
      const message = (socialError as Error).message;
      setError(message);
      toast.error(message);
      setPendingProvider(null);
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
        const signUpResult = await authClient.signUp.email({
          name: name.trim() || email.split("@")[0],
          email,
          password,
        });
        if (signUpResult.error) {
          throw new Error(signUpResult.error.message ?? "Could not sign up.");
        }
        const signUpData = signUpResult.data as unknown as
          | { requiresEmailConfirmation?: boolean; message?: string }
          | null;
        if (signUpData?.requiresEmailConfirmation) {
          const message =
            signUpData.message ??
            "Account created. Check your email for the confirmation link, then sign in.";
          setNotice(message);
          toast.success(message);
          setPending(false);
          return;
        }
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

  const nameParts = appName.split(" ");
  const nameFirst = nameParts[0] ?? appName;
  const nameRest = nameParts.slice(1).join(" ");

  return (
    <div
      ref={rootRef}
      data-app={appName.toLowerCase().startsWith("freechat") ? "freechat" : "anthony"}
      className="login-clone"
    >
      <video
        className="lc-bg"
        poster={appName.toLowerCase().startsWith("freechat") ? "/freechat-bg-poster.jpg" : "/auth-bg.jpg"}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden
        tabIndex={-1}
      />
      <div aria-hidden className="lc-wash" />
      <div aria-hidden className="lc-shade" />

      {splash ? (
        <div className="lc-splash px-4" aria-hidden>
          <h1 className="lc-name">
            {nameFirst}
            {nameRest ? <span className="lc-line2">{nameRest}</span> : null}
          </h1>
          <div className="lc-rule" aria-hidden />
          <div
            className="mt-2 size-9 animate-spin rounded-full border-2 border-fuchsia-400/25 border-t-cyan-300"
            aria-hidden
          />
        </div>
      ) : null}

      <div className="lc-theme">
        <ThemeToggle compact />
      </div>
      <div className="lc-main">
        <div>
          <h1 className="lc-name">
            {nameFirst}
            {nameRest ? <span className="lc-line2">{nameRest}</span> : null}
          </h1>
          <div className="lc-rule" aria-hidden />
        </div>

        <div className="lc-card glass-panel neon-frame w-full text-card-foreground">
        {mode === "forgot-password" || mode === "reset-password" ? (
          <div className="mb-6 space-y-1.5">
            <h2 className="text-xl font-semibold tracking-tight sm:text-lg">
              {titles[mode]}
            </h2>
            <p className="text-sm text-muted-foreground">{subtitles[mode]}</p>
          </div>
        ) : null}

        {supabaseGoogle && (mode === "sign-in" || mode === "sign-up") ? (
          <div className="mb-5 space-y-4">
            <div className="grid gap-2.5">
              <button
                type="button"
                onClick={handleSupabaseGoogle}
                disabled={pendingProvider !== null || pending}
                className={`flex h-12 w-full items-center justify-center gap-3 rounded-md text-base font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-60 ${PROVIDER_BUTTON_STYLES.google}`}
              >
                {pendingProvider === "supabase-google" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ProviderIcon provider="google" className="size-5" />
                )}
                {pendingProvider === "supabase-google"
                  ? "Redirecting…"
                  : "Continue with Google"}
              </button>
            </div>
            {providers.filter((p) => p !== "google").length > 0 ? (
              <>
                <div className="flex items-center gap-3" aria-hidden>
                  <span className="h-px flex-1 bg-border" />
                  <span className="font-display text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    or
                  </span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <div className="grid gap-2.5">
                  {providers
                    .filter((p) => p !== "google")
                    .map((provider) => {
                      const isPending = pendingProvider === provider;
                      return (
                        <button
                          key={provider}
                          type="button"
                          onClick={() => handleProvider(provider)}
                          disabled={pendingProvider !== null || pending}
                          className={`flex h-12 w-full items-center justify-center gap-3 rounded-md text-base font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-60 ${PROVIDER_BUTTON_STYLES[provider]}`}
                        >
                          {isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <ProviderIcon provider={provider} className="size-5" />
                          )}
                          {isPending
                            ? "Redirecting…"
                            : `Continue with ${PROVIDER_LABELS[provider]}`}
                        </button>
                      );
                    })}
                </div>
              </>
            ) : null}
            <div className="flex items-center gap-3" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              <span className="font-display text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                or
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        ) : providers.length > 0 && (mode === "sign-in" || mode === "sign-up") ? (
          <div className="mb-5 space-y-4">
            <div className="grid gap-2.5">
              {providers.map((provider) => {
                const isPending = pendingProvider === provider;
                return (
                  <button
                    key={provider}
                    type="button"
                    onClick={() => handleProvider(provider)}
                    disabled={pendingProvider !== null || pending}
                    className={`flex h-12 w-full items-center justify-center gap-3 rounded-md text-base font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-60 ${PROVIDER_BUTTON_STYLES[provider]}`}
                  >
                    {isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ProviderIcon provider={provider} className="size-5" />
                    )}
                    {isPending
                      ? "Redirecting…"
                      : `Continue with ${PROVIDER_LABELS[provider]}`}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              <span className="font-display text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                or
              </span>
              <span className="h-px flex-1 bg-border" />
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
                className="h-12 text-base focus-visible:border-brand/70 focus-visible:ring-brand/25"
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
                className="h-12 text-base focus-visible:border-brand/70 focus-visible:ring-brand/25"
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
                  className="h-12 pr-12 text-base focus-visible:border-brand/70 focus-visible:ring-brand/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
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
            <p role="alert" className="text-sm text-destructive">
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

        <p className="mt-6 text-center text-sm text-muted-foreground">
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
