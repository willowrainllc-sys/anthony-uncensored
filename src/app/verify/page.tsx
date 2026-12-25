"use client";
import { BrandLockup } from "@/components/brand";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function VerifyPage() {
  const [state, setState] = useState<{ configured?: boolean; verified?: boolean; error?: string }>({});
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("inquiryId");
    fetch(`/api/age-verify${id ? `?inquiryId=${encodeURIComponent(id)}` : ""}`).then(r => r.json()).then(setState).catch(() => {});
  }, []);
  async function start() {
    const res = await fetch("/api/age-verify", { method: "POST" });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
    else setState(data);
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">
      <BrandLockup compact className="mb-4 text-sm" />
      <h1 className="font-display text-2xl font-bold">Verify you&apos;re 18+</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Age verification is handled by Persona. Your ID is checked by Persona, not stored by this app.
        We only keep a verified flag on your account. You can ask us to delete verification data anytime.
      </p>
      {state.verified ? (
        <p className="mt-6 rounded-lg border border-border p-4 text-sm">Verified ✓ — <Link href="/" className="underline">go to chat</Link></p>
      ) : state.configured === false ? (
        <p className="mt-6 rounded-lg border border-border p-4 text-sm">Age verification is not available on this deployment yet. No one is marked verified until Persona approves an inquiry.</p>
      ) : (
        <button onClick={start} className="brand-btn mt-6 min-h-11 rounded-lg px-4 font-semibold">Start Persona verification</button>
      )}
      {state.error ? <p className="mt-3 text-sm text-destructive">{state.error}</p> : null}
    </main>
  );
}
