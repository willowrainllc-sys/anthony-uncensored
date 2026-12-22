/**
 * Brand identity for this deployment, env-driven so the same codebase serves
 * Anthony Uncensored and Freechat Uncensored with correct branding per
 * deployment (NEXT_PUBLIC_SITE_NAME / NEXT_PUBLIC_SITE_SHORT_NAME /
 * NEXT_PUBLIC_SITE_URL set in each Vercel project).
 */
const siteName =
  process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "Anthony Uncensored";
const shortName =
  process.env.NEXT_PUBLIC_SITE_SHORT_NAME?.trim() ||
  (siteName.startsWith("Freechat") ? "Freechat" : "Anthony");

export const SITE = {
  name: siteName,
  shortName,
  tagline: "Uncensored AI chat, code and image tools.",
  description: `${siteName} is an unfiltered AI assistant for chat, code and image generation. Ask anything, build anything, and keep your history saved to your account.`,
  keywords: [
    "uncensored AI",
    "AI chat",
    "AI assistant",
    "image generation",
    "uncensored chatbot",
    "AI coding",
  ],
} as const;

export const DEFAULT_SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (siteName.startsWith("Freechat")
    ? "https://freechatuncensored.com"
    : "https://anthonyuncensored.com");
