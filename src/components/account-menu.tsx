"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CreditCard, LogOut, Mail, Plug, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { ProfileAvatar } from "@/components/avatar-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({
  name,
  email,
  planLabel,
  open,
  onOpenChange,
}: {
  name: string;
  email: string;
  planLabel?: string | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const initial = (name || email).trim().charAt(0).toUpperCase();

  async function signOut() {
    setPending(true);
    try {
      // Clears both the Better Auth session and the Supabase Auth cookies.
      await fetch("/api/account/signout", { method: "POST" });
      await authClient.signOut().catch(() => undefined);
      toast.success("Signed out.");
      router.replace("/auth/sign-in");
      router.refresh();
    } catch {
      toast.error("Could not sign out.");
      setPending(false);
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Account menu"
          className="size-10 overflow-hidden rounded-full border p-0 text-sm font-medium sm:size-9"
        >
          <ProfileAvatar size={36} fallback={initial || "?"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{email}</p>
          {planLabel ? (
            <p className="mt-1 text-xs font-medium text-brand">{planLabel}</p>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <UserIcon className="size-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/agent">
            <Mail className="size-4" />
            Agent &amp; mail
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/connectors">
            <Plug className="size-4" />
            Connectors
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/?terminal=1">Terminal / PowerShell</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/billing">
            <CreditCard className="size-4" />
            Plan &amp; billing
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={pending} onClick={() => void signOut()}>
          <LogOut className="size-4" />
          {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
