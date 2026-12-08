"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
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
}

export function AuthForm({ mode, token, appName }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    setPending(true);

    try {
      if (mode === "sign-up") {
        const { error: signUpError } = await authClient.signUp.email({
          name: name.trim() || email.split("@")[0],
          email,
          password,
        });
        if (signUpError) throw new Error(signUpError.message ?? "Could not sign up.");
        setNotice(
          "Account created. Check your email for the verification link, then sign in.",
        );
        toast.success("Account created. Verify your email to continue.");
        setPending(false);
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
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-6 space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">{titles[mode]}</h1>
          <p className="text-sm text-muted-foreground">{subtitles[mode]}</p>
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
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Forgot?
                  </Link>
                ) : null}
              </div>
              <Input
                id="password"
                type="password"
                autoComplete={
                  mode === "sign-in" ? "current-password" : "new-password"
                }
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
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

          <Button type="submit" className="w-full" disabled={pending}>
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

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "sign-in" ? (
            <>
              No account?{" "}
              <Link href="/auth/sign-up" className="font-medium text-foreground hover:underline">
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/auth/sign-in" className="font-medium text-foreground hover:underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
