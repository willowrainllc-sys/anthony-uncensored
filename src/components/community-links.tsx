"use client";

import { AtSign, Facebook, Instagram, MessageCircle, Music2, Youtube } from "lucide-react";
import { SOCIAL_CHANNELS, COMMUNITY_CHANNELS, type SocialChannel } from "@/lib/social";
import { SITE } from "@/lib/branding";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof Youtube> = {
  discord: MessageCircle,
  x: AtSign,
  reddit: MessageCircle,
  youtube: Youtube,
  facebook: Facebook,
  instagram: Instagram,
  threads: AtSign,
  tiktok: Music2,
};

function ChannelRow({ channel, compact }: { channel: SocialChannel; compact?: boolean }) {
  const Icon = ICONS[channel.id] ?? AtSign;
  const label = channel.id === "discord" ? "Community" : channel.label;
  const inner = (
    <>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {!compact && (
        <span className="truncate text-xs text-muted-foreground">
          {channel.href ? channel.name : "Coming soon"}
        </span>
      )}
    </>
  );
  const cls = cn(
    "flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium",
    channel.href ? "hover:bg-muted" : "cursor-default opacity-60",
  );
  return channel.href ? (
    <a href={channel.href} target="_blank" rel="noreferrer" className={cls} aria-label={`${SITE.name} on ${channel.label}: ${channel.name}`}>
      {inner}
    </a>
  ) : (
    <span className={cls} aria-disabled="true" title={`${channel.name} — coming soon`}>
      {inner}
    </span>
  );
}

/** Sidebar hamburger sections: Resources / Services / Community (main join links). */
export function SidebarCommunity() {
  return (
    <div className="space-y-4 px-3 pb-2">
      <section aria-label="Resources">
        <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">Resources</p>
        <a href="/about" className="flex h-9 items-center rounded-md px-3 text-sm hover:bg-muted">Tutorial</a>
        <a href="/about" className="flex h-9 items-center rounded-md px-3 text-sm hover:bg-muted">Docs</a>
        <a href="/feed" className="flex h-9 items-center rounded-md px-3 text-sm hover:bg-muted">Blog</a>
      </section>
      <section aria-label="Services">
        <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">Services</p>
        <a href="/connectors" className="flex h-9 items-center rounded-md px-3 text-sm hover:bg-muted">Agent+</a>
      </section>
      <section aria-label="Community" className={cn("rounded-lg border p-1", SITE.isFreechat ? "border-lime-400/40" : "border-sky-400/40")}>
        <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide">Community — join us</p>
        {COMMUNITY_CHANNELS.map((c) => <ChannelRow key={c.id} channel={c} />)}
        <div className="grid grid-cols-2">
          {SOCIAL_CHANNELS.filter((c) => !c.community).map((c) => <ChannelRow key={c.id} channel={c} compact />)}
        </div>
      </section>
    </div>
  );
}

/** Footer social row — same channels/config as the sidebar. */
export function FooterSocial() {
  return (
    <nav aria-label={`${SITE.name} social channels`} className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
      {SOCIAL_CHANNELS.map((c) =>
        c.href ? (
          <a key={c.id} href={c.href} target="_blank" rel="noreferrer" className="transition-colors hover:text-foreground">
            {c.id === "discord" ? "Community" : c.label}
          </a>
        ) : (
          <span key={c.id} aria-disabled="true" title={`${c.name} — coming soon`} className="opacity-60">
            {c.id === "discord" ? "Community" : c.label}
          </span>
        ),
      )}
    </nav>
  );
}
