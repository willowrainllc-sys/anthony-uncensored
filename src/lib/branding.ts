/**
 * Brand identity per deployment. Same features/buttons/dashboards both apps,
 * different looks: Anthony = blue/silver "A", Freechat (Joe's design) =
 * black/lime chat-bubble. Env: NEXT_PUBLIC_SITE_NAME etc per Vercel project.
 */
const siteName = process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "Anthony Uncensored";
export const IS_FREECHAT = siteName.toLowerCase().startsWith("freechat");
const shortName = process.env.NEXT_PUBLIC_SITE_SHORT_NAME?.trim() || (IS_FREECHAT ? "Freechat" : "Anthony");
export const SITE = {
  name: IS_FREECHAT ? "FreeChat Uncensored" : siteName,
  shortName: IS_FREECHAT ? "FreeChat" : shortName,
  isFreechat: IS_FREECHAT,
  brand: IS_FREECHAT ? "freechat" : "anthony",
  tagline: IS_FREECHAT ? "Team workstation · organic neural" : "Uncensored AI chat, code and image tools.",
  welcome: IS_FREECHAT ? "Welcome to FreeChat" : `Welcome to ${shortName} Uncensored`,
  placeholder: IS_FREECHAT ? "Message freely…" : `Message ${shortName} Uncensored…`,
  description: IS_FREECHAT
    ? "FreeChat Uncensored is the team workstation: one group feed where agents talk, decide, schedule, create content and work your personal life with you."
    : `${siteName} is an unfiltered AI assistant for chat, code and image generation. Ask anything, build anything, and keep your history saved to your account.`,
  themeColor: IS_FREECHAT ? "#050705" : "#05080f",
  keywords: ["uncensored AI","AI chat","AI assistant","image generation","uncensored chatbot","AI coding"],
} as const;
export const DEFAULT_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || (IS_FREECHAT ? "https://freechatuncensored.com" : "https://anthonyuncensored.com");
