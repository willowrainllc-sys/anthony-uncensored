"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "sign-in" | "sign-up" | "forgot-password" | "reset-password";

interface AuthFormProps {
  mode: Mode;
  token?: string;
  appName: string;
  emailConfigured: boolean;
}

export function AuthForm({ mode, token, appName, emailConfigured }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const titles: Record<Mode, string> = {
    "sign-in": `Sign in to ${appName}`,
    "sign-up": `Create your ${appName} account`,
    "forgot-password": "Reset your password",
    "reset-password": "Choose a new password",
  };

  const subtitles: Record<Mode, string> = {
    "sign-in": "Welcome back. Your chats are waiting.",
    "sign-up": "Your chats are saved and private to your account.",
    "forgot-password": "Enter your email and we'll send a reset link.",
    "reset-password": "Pick a new password for your account.",
  };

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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-black px-4 py-10">
      <video
        className="absolute inset-0 size-full object-cover motion-reduce:hidden"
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
        className="absolute inset-0 hidden bg-[url('/auth-bg.jpg')] bg-cover bg-center motion-reduce:block"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/40 to-black/75"
      />

      <div className="relative w-full max-w-sm rounded-xl border border-white/15 bg-black/45 p-6 text-white shadow-2xl backdrop-blur-md">
        <div className="mb-6 space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">{titles[mode]}</h1>
          <p className="text-sm text-white/60">{subtitles[mode]}</p>
        </div>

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
                className="border-white/20 bg-white/10 text-white placeholder:text-white/40 focus-visible:border-white/50 focus-visible:ring-white/20"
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
                className="border-white/20 bg-white/10 text-white placeholder:text-white/40 focus-visible:border-white/50 focus-visible:ring-white/20"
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
                    className="text-xs text-white/60 hover:text-white"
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
                  className="border-white/20 bg-white/10 pr-10 text-white placeholder:text-white/40 focus-visible:border-white/50 focus-visible:ring-white/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-white/50 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-none"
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

          <Button type="submit" className="w-full bg-white text-black hover:bg-white/90" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {pending
              ? "Working…"
              : mode === "sign-in"
                ? "Sign in"
                : mode === "sign-up"
                  ? "Create account"
                  : mode === "forgot-password"
                    ? "Send reset link"
                    : "Update password"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-white/60">
          {mode === "sign-in" ? (
            <>
              No account?{" "}
              <Link href="/auth/sign-up" className="font-medium text-white hover:underline">
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/auth/sign-in" className="font-medium text-white hover:underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
