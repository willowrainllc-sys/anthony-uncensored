export type MediaKind = "image" | "video";

const IMAGE_NOUNS =
  /\b(image|picture|photo|photograph|drawing|illustration|artwork|art|render|painting|portrait|wallpaper|poster|logo|icon|sticker|meme|concept art|sketch|mockup)\b/i;
const VIDEO_NOUNS = /\b(video|clip|animation|animated|gif|movie|reel|footage)\b/i;
const MAKING_VERBS =
  /\b(make|create|generate|draw|design|render|paint|show me|give me|produce|imagine|visuali[sz]e)\b/i;

/**
 * Cheap intent check: a making verb next to an image/video noun. Deliberately
 * conservative so normal questions ("how do image models work") don't trigger
 * generation.
 */
export function detectMediaIntent(text: string): MediaKind | null {
  const clean = text.trim();
  if (!clean || clean.length > 1200) return null;
  if (!MAKING_VERBS.test(clean)) return null;
  if (VIDEO_NOUNS.test(clean)) return "video";
  if (IMAGE_NOUNS.test(clean)) return "image";
  return null;
}

/** Strips the "make an image of…" wrapper so the model gets a clean prompt. */
export function extractPrompt(text: string) {
  const prompt = text
    .trim()
    .replace(
      /^(please\s+)?(can you\s+)?(make|create|generate|draw|design|render|paint|produce|show me|give me)\s+(me\s+)?(an?|some|the)?\s*(image|picture|photo|photograph|drawing|illustration|artwork|art|render|painting|portrait|wallpaper|poster|logo|icon|sticker|meme|sketch|mockup|video|clip|animation|gif|movie|reel|footage)\s*(of|showing|with|about|for)?\s*/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return prompt || text.trim();
}

export const IMAGE_MARKDOWN = /!\[([^\]]*)\]\((\/[^\s)]+)\)/g;

export interface ParsedImage {
  alt: string;
  src: string;
}
