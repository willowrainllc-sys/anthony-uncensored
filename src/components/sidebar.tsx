"use client";

import { MessageSquarePlus, MessagesSquare, Settings, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  name: string;
  tagline: string;
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
}

export function Sidebar({ name, tagline, open, onClose, onNewChat }: SidebarProps) {
  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-black/40 transition-opacity md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        aria-label="Main navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r bg-background transition-transform duration-200",
          "md:static md:z-auto md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full md:hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{tagline}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close sidebar"
            className="md:hidden"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="px-3">
          <Button
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="w-full justify-start gap-2"
            variant="secondary"
          >
            <MessageSquarePlus className="size-4" />
            New chat
          </Button>
        </div>

        <nav className="mt-4 flex-1 space-y-1 px-3">
          <a
            href="#"
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <MessagesSquare className="size-4" />
            Chat
          </a>
          <a
            href="#"
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
          >
            <Settings className="size-4" />
            Settings
          </a>
        </nav>

        <div className="border-t px-4 py-3">
          <p className="text-xs text-muted-foreground">
            History stays in this tab. Reloading starts fresh.
          </p>
        </div>
      </aside>
    </>
  );
}
