/**
 * Brand identity for this deployment. Deliberately separate from the model
 * config in `system.ts`: the product name must never fall back to a model name
 * like "DeepSeek V4.1 Flash" in the browser tab or search results.
 */
export const SITE = {
  name: "Anthony Uncensored",
  shortName: "Anthony",
  tagline: "Uncensored AI chat, code and image tools.",
  description:
    "Anthony Uncensored is an unfiltered AI assistant for chat, code and image generation. Ask anything, build anything, and keep your history saved to your account.",
  keywords: [
    "uncensored AI",
    "AI chat",
    "AI assistant",
    "image generation",
    "uncensored chatbot",
    "AI coding",
  ],
} as const;

export const DEFAULT_SITE_URL = "https://anthonyuncensored.com";
