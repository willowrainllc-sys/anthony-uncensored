export type MediaKind = "image" | "video";

const IMAGE_NOUNS =
  /\b(images?|pictures?|pics?|photos?|photographs?|drawings?|illustrations?|artwork|art|renders?|paintings?|portraits?|wallpapers?|posters?|logos?|icons?|stickers?|memes?|concept art|sketches?|mockups?|avatars?|thumbnails?|banners?|flyers?)\b/i;
const VIDEO_NOUNS = /\b(videos?|clips?|animations?|animated|gifs?|movies?|reels?|footage|mp4)\b/i;
const MAKING_VERBS =
  /\b(make|create|generate|draw|design|render|paint|sketch|illustrate|produce|imagine|visuali[sz]e|animate)\b/i;
const DRAW_VERBS = /\b(draw|paint|sketch|illustrate|animate)\b/i;
const ASK_VERBS = /\b(show me|give me|send me|get me|i want|i need|let me see|bring me)\b/i;
// Things "make/create" usually means text/code for — not an image.
const NON_VISUAL =
  /\b(code|app|website|web ?site|web ?app|program|script|function|api|list|plan|email|letter|essay|story|poem|song|lyrics|resume|document|spreadsheet|table|schedule|account|password|money|decision|mistake|difference|summary|outline|itinerary|recipe|joke|quiz|game|bot|server|database|query|report|presentation|slides?|business|store|shop|product page|landing page|form|button|menu|dashboard|ui|ux|layout|component|class|test|file|folder|backup|call|appointment|reservation|booking|order|payment|invoice|contract|proposal|pitch|ad copy|caption|hashtags?|tweet|post about|blog)\b/i;
// Pure questions about media/models — answer in text, don't generate.
const INFO_QUESTION =
  /^\s*(what|why|how|when|where|who|which|explain|describe|tell me about|is|are|does|do)\b/i;
const CAPABILITY_QUESTION =
  /\b(can|could|are) you (make|create|generate|draw|do) (images?|pictures?|photos?|videos?|art)\b\??\s*$/i;

/**
 * Intent check tuned Dec 22 after chat answered "I can't generate images"
 * to plain asks. Catches: verb+noun, draw/paint/animate + subject,
 * noun-first asks ("pictures of…", "a photo of…"), "show me / I want …",
 * make/create + a visual subject, /image /video commands, and follow-ups
 * ("another one", "make it blue") when the previous turn was media.
 * Info questions ("what is sana", "how do image models work") stay text.
 */
export function detectMediaIntent(
  text: string,
  previousMediaPrompt?: string | null,
): MediaKind | null {
  const clean = text.trim();
  if (!clean || clean.length > 1200) return null;

  const cmd = clean.match(/^\/(image|img|draw|picture|video|animate|gif)\b/i);
  if (cmd) return /video|animate|gif/i.test(cmd[1]) ? "video" : "image";

  if (CAPABILITY_QUESTION.test(clean)) return null;
  const infoQ = INFO_QUESTION.test(clean) && !/\bof\b.+/i.test(clean.replace(/^(what|how|why)[^?]*\b(image|picture|photo|video)s?\b/i, ""));
  // "can you make an image of X" is a request, not an info question.
  const canYouMake = /\b(can|could|will|would) you\b/i.test(clean) && MAKING_VERBS.test(clean);

  const hasVideo = VIDEO_NOUNS.test(clean);
  const hasImage = IMAGE_NOUNS.test(clean);
  const hasMake = MAKING_VERBS.test(clean);

  if (hasVideo && (hasMake || ASK_VERBS.test(clean) || /^\s*(a|an|the)?\s*(video|clip|animation|gif|reel)\b/i.test(clean))) {
    if (infoQ && !canYouMake) return null;
    return "video";
  }
  if (DRAW_VERBS.test(clean) && clean.split(/\s+/).length >= 2) {
    if (/^\s*(how|what|why)\b/i.test(clean)) return null;
    return /\banimate\b/i.test(clean) ? "video" : "image";
  }
  if (hasImage && (hasMake || ASK_VERBS.test(clean))) {
    if (infoQ && !canYouMake) return null;
    return "image";
  }
  // Noun-first: "pictures of Chinese people", "a photo of a robot", "pic of…"
  if (/^\s*(please\s+)?(a|an|some|the)?\s*(images?|pictures?|pics?|photos?|photographs?|drawings?|illustrations?|paintings?|portraits?|wallpapers?|posters?|logos?|videos?|clips?|animations?|gifs?|reels?)\s+(of|showing|with|about|for)\b/i.test(clean)) {
    return hasVideo && !hasImage ? "video" : "image";
  }
  // "make/create/generate <visual subject>" with no noun: "make a robot in neon city"
  if (/^\s*(please\s+)?(can you\s+|could you\s+)?(make|create|generate|design|render|produce)\s+(me\s+)?(a|an|some|the)\b/i.test(clean) && !NON_VISUAL.test(clean)) {
    return "image";
  }
  // "show me / I want a …" visual subject, not "show me how…"
  if (ASK_VERBS.test(clean) && !/\b(how|why|what|when|where)\b/i.test(clean) && !NON_VISUAL.test(clean) && /\b(a|an|some)\b/i.test(clean)) {
    return hasVideo ? "video" : "image";
  }
  // Follow-ups after a generated image/video.
  if (previousMediaPrompt) {
    if (/^\s*(another( one)?|again|one more|more|redo|regenerate|same( but.*)?|make it\b.*|now make\b.*|change it\b.*|edit (it|that)\b.*|in (red|blue|green|black|white|anime|realistic|cartoon) style\b.*)\s*[.!]?\s*$/i.test(clean) || /^\s*(another|same|make it|now)\b/i.test(clean)) {
      return "image";
    }
    if (/\b(animate (it|that|this)|make (it|that) (a )?video|turn (it|that) into a video)\b/i.test(clean)) return "video";
  }
  return null;
}

/** Strips the "make an image of…" wrapper so the model gets a clean prompt. */
export function extractPrompt(text: string, previousMediaPrompt?: string | null) {
  const clean = text.trim();
  if (previousMediaPrompt && /^\s*(another( one)?|again|one more|more|redo|regenerate)\b/i.test(clean)) {
    return previousMediaPrompt;
  }
  if (previousMediaPrompt && /^\s*(same|make it|now|change it|edit)/i.test(clean)) {
    return `${previousMediaPrompt}, ${clean.replace(/^\s*(same but|make it|now make it|change it to|edit it to)\s*/i, "")}`;
  }
  const prompt = clean
    .replace(/^\/(image|img|draw|picture|video|animate|gif)\s*/i, "")
    .replace(
      /^(please\s+)?(can you\s+|could you\s+|will you\s+)?(make|create|generate|draw|design|render|paint|sketch|illustrate|produce|animate|show me|give me|send me|get me)\s+(me\s+)?(an?|some|the)?\s*(images?|pictures?|pics?|photos?|photographs?|drawings?|illustrations?|artwork|art|renders?|paintings?|portraits?|wallpapers?|posters?|logos?|icons?|stickers?|memes?|sketches?|mockups?|videos?|clips?|animations?|gifs?|movies?|reels?|footage)?\s*(of|showing|with|about|for)?\s*/i,
      "",
    )
    .replace(/^(i want|i need|let me see)\s+(an?|some|the)?\s*/i, "")
    .replace(/^(an?|some|the)?\s*(images?|pictures?|pics?|photos?|photographs?|drawings?|illustrations?|paintings?|portraits?|wallpapers?|posters?|logos?|videos?|clips?|animations?|gifs?|reels?)\s+(of|showing|with|about|for)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return prompt || clean;
}

export const IMAGE_MARKDOWN = /!\[([^\]]*)\]\((\/[^\s)]+)\)/g;

export interface ParsedImage {
  alt: string;
  src: string;
}
