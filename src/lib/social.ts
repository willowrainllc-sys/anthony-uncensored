import { SITE } from "@/lib/branding";

/**
 * Official social/community channels per deployment (Anthony vs FreeChat use
 * the same code; set different env values in each Vercel project).
 * Placeholder names are reserved-style handles only — a channel is linked
 * ONLY when its env URL is set, so nothing fake-live is ever shown.
 * Env: NEXT_PUBLIC_SOCIAL_<CHANNEL>_URL
 */
const handle = SITE.isFreechat ? "FreeChatUncensored" : "AnthonyUncensored";
const env = (v?: string) => v?.trim() || null;

export interface SocialChannel {
  id: string;
  label: string;
  /** Planned/reserved name shown until the real page exists. */
  name: string;
  href: string | null;
  envName: string;
  community?: boolean;
}

export const SOCIAL_CHANNELS: SocialChannel[] = [
  { id: "discord", label: "Community", name: `${SITE.name} Discord`, href: env(process.env.NEXT_PUBLIC_SOCIAL_DISCORD_URL), envName: "NEXT_PUBLIC_SOCIAL_DISCORD_URL", community: true },
  { id: "x", label: "X / Twitter", name: `@${handle}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_X_URL), envName: "NEXT_PUBLIC_SOCIAL_X_URL", community: true },
  { id: "reddit", label: "Reddit", name: `r/${handle}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_REDDIT_URL), envName: "NEXT_PUBLIC_SOCIAL_REDDIT_URL", community: true },
  { id: "youtube", label: "YouTube", name: `@${handle}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE_URL), envName: "NEXT_PUBLIC_SOCIAL_YOUTUBE_URL" },
  { id: "facebook", label: "Facebook", name: SITE.name, href: env(process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK_URL), envName: "NEXT_PUBLIC_SOCIAL_FACEBOOK_URL" },
  { id: "instagram", label: "Instagram", name: `@${handle.toLowerCase()}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL), envName: "NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL" },
  { id: "threads", label: "Threads", name: `@${handle.toLowerCase()}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_THREADS_URL), envName: "NEXT_PUBLIC_SOCIAL_THREADS_URL" },
  { id: "tiktok", label: "TikTok", name: `@${handle.toLowerCase()}`, href: env(process.env.NEXT_PUBLIC_SOCIAL_TIKTOK_URL), envName: "NEXT_PUBLIC_SOCIAL_TIKTOK_URL" },
];

export const COMMUNITY_CHANNELS = SOCIAL_CHANNELS.filter((c) => c.community);
