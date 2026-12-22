"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BillingActions({
  configured,
  subscribed,
}: {
  configured: boolean;
  subscribed: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState(false);

  const sessionId = searchParams.get("session_id");

  async function startCheckout() {
    setPending(true);
    try {
      const response = await fetch("/api/billing/subscribe", { method: "POST" });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        toast.error(data.error ?? "Could not start checkout.");
        setPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      toast.error("Could not start checkout.");
      setPending(false);
    }
  }

  async function openPortal() {
    setPending(true);
    try {
      const response = await fetch("/api/billing/portal", { method: "POST" });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        toast.error(data.error ?? "Could not open the billing portal.");
        setPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      toast.error("Could not open the billing portal.");
      setPending(false);
    }
  }

  async function confirm(sessionId: string) {
    setPending(true);
    try {
      const response = await fetch("/api/billing/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      if (response.ok) {
        toast.success("Subscription active. Everything is unlocked.");
        router.replace("/billing");
        router.refresh();
      } else {
        const data = (await response.json()) as { error?: string };
        toast.error(data.error ?? "Could not confirm your payment yet.");
        setPending(false);
      }
    } catch {
      toast.error("Could not confirm your payment yet.");
      setPending(false);
    }
  }

  if (subscribed) {
    return (
      <Button onClick={() => void openPortal()} disabled={pending} className="mt-4 w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? "Opening…" : "Manage subscription"}
      </Button>
    );
  }

  if (sessionId) {
    return (
      <Button onClick={() => void confirm(sessionId)} disabled={pending} className="mt-4 w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? "Confirming your payment…" : "Confirm payment"}
      </Button>
    );
  }

  return (
    <Button
      onClick={() => void startCheckout()}
      disabled={pending || !configured}
      className="mt-4 w-full"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      {pending ? "Starting checkout…" : "Subscribe"}
    </Button>
  );
}
