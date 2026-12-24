"use client";

import { useState } from "react";
import { Bell, Blocks, Cpu, GraduationCap, MessageSquarePlus, MessagesSquare, LayoutGrid, Mail, MonitorSmartphone, Newspaper, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BrandLockup } from "@/components/brand";
import { SITE } from "@/lib/branding";
import WebAd from "@/components/web-ad";
import { SidebarCommunity } from "@/components/community-links";
import { McpPanel, ProviderPanel } from "@/components/hamburger-panels";
import { cn } from "@/lib/utils";
import type { SessionSummary } from "@/lib/chat";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  sessions: SessionSummary[];
  activeId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function formatWhen(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const diff = (now.getTime() - date.getTime()) / 86_400_000;
  if (diff < 7) return date.toLocaleDateString([], { weekday: "short" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function Sidebar({
  open,
  onClose,
  onNewChat,
  sessions,
  activeId,
  loading,
  onSelect,
  onDelete,
}: SidebarProps) {
  const [panel, setPanel] = useState<"provider" | "mcp" | null>(null);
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
        aria-label="Chat history"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[min(20rem,85vw)] shrink-0 flex-col border-r bg-sidebar transition-transform duration-200",
          "md:static md:z-auto md:w-72 md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="min-w-0">
            <BrandLockup compact className="text-[0.9rem]" />
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close sidebar"
            className="-mr-1 size-10 md:hidden"
          >
            <X className="size-5" />
          </Button>
        </div>

        <nav aria-label="App" className="px-3 pb-2">
          <a href="/feed" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <Newspaper className="size-4" /> Feed
          </a>
          <a href="/workspace" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <LayoutGrid className="size-4" /> Workspace
          </a>
          <a href="/connectors" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">Connectors</a>
          <a href="/agent" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <Mail className="size-4" /> Agent &amp; mail
          </a>
          <a href="/remote" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <MonitorSmartphone className="size-4" /> Remote
          </a>
          <button type="button" onClick={() => setPanel("provider")} className="flex h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium hover:bg-muted">
            <Cpu className="size-4" /> Provider
          </button>
          <button type="button" onClick={() => setPanel("mcp")} className="flex h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium hover:bg-muted">
            <Blocks className="size-4" /> MCP
          </button>
          <a href="/notifications" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <Bell className="size-4" /> Notifications
          </a>
          <a href="/tutorial" className="flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted">
            <GraduationCap className="size-4" /> Tutorial
          </a>
        </nav>

        <div className="px-3">
          <Button
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="h-11 w-full justify-start gap-2"
            variant="secondary"
          >
            <MessageSquarePlus className="size-4" />
            {SITE.isFreechat ? "+ New chat" : "New chat"}
          </Button>
        </div>

        <div className="mt-4 overflow-y-auto overscroll-contain"><SidebarCommunity /></div>
        <div className="mt-2 flex min-h-0 flex-1 flex-col">
          <p className="px-4 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Recent chats
          </p>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {loading ? (
              <div className="space-y-2 px-2">
                {[0, 1, 2].map((row) => (
                  <Skeleton key={row} className="h-9 w-full" />
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <div className="mx-2 rounded-lg border border-dashed px-3 py-6 text-center">
                <MessagesSquare className="mx-auto mb-2 size-5 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  {SITE.isFreechat ? "No chats yet" : "No saved chats yet. Send a message and it appears here."}
                </p>
              </div>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-md",
                    activeId === session.id ? "bg-muted" : "hover:bg-muted/60",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(session.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 rounded-md px-3 py-2.5 text-left"
                  >
                    <p className="truncate text-sm">{session.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatWhen(session.updatedAt)}
                    </p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mr-1 size-8 shrink-0 opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label={`Delete ${session.title}`}
                    onClick={() => onDelete(session.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <WebAd format="sidebar" className="empty:hidden" />
        </div>
      </aside>
      {panel === "provider" && <ProviderPanel onClose={() => setPanel(null)} />}
      {panel === "mcp" && <McpPanel onClose={() => setPanel(null)} />}
    </>
  );
}
