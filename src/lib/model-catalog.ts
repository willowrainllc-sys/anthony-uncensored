/**
 * The catalogue of models the chat can use. This module is pure data plus
 * helpers, so the client picker and the server routes share one source of
 * truth. Availability is *not* stored here: the server resolves it per request
 * from the environment so the UI never offers a model that would fail.
 */

export type ModelModality = "chat" | "image" | "video";

/** Where a model actually runs. */
export type ModelProvider =
  | "ideavo"
  | "venice"
  | "chutes"
  | "openrouter"
  | "huggingface"
  | "free"
  | "local";

export type ModelStatus = "ready" | "needs-key" | "local";

export interface ModelDefinition {
  id: string;
  label: string;
  modality: ModelModality;
  provider: ModelProvider;
  blurb: string;
  /** Context/tag shown as a small badge, e.g. "abliterated". */
  tag?: string;
}

export interface ModelOption extends ModelDefinition {
  status: ModelStatus;
  /** True when this entry is the "Auto" router. */
  auto?: boolean;
}

export const AUTO_ID = "auto";

/**
 * Auto is not a model, it is a router: the server inspects the last message and
 * picks the best ready model for the job (code/chat vs. image vs. video).
 */
export const AUTO_MODEL: ModelOption = {
  id: AUTO_ID,
  label: "Auto",
  modality: "chat",
  provider: "local",
  blurb: "Picks the best available model for each message.",
  status: "ready",
  auto: true,
};

export const MODEL_CATALOG: readonly ModelDefinition[] = [
  // --- Chat -------------------------------------------------------------
  {
    id: "free/public-chat",
    label: "Free public chat",
    modality: "chat",
    provider: "free",
    blurb: "No API key needed. Shared public fallback — may queue at busy times.",
    tag: "free",
  },
  {
    id: "deepseek/deepseek-v4.1-flash-1017",
    label: "DeepSeek V4.1 Flash",
    modality: "chat",
    provider: "ideavo",
    blurb: "Fast, unfiltered general chat and code. Included.",
    tag: "uncensored",
  },

  // --- Venice uncensored -------------------------------------------------
  // Real Venice model IDs, verified against GET https://api.venice.ai/api/v1/models.
  // Each is an abliterated/uncensored build with a public Hugging Face source.
  {
    id: "venice-uncensored-1-2",
    label: "Venice Uncensored 1.2",
    modality: "chat",
    provider: "venice",
    blurb: "Unfiltered chat and roleplay. Dolphin-Mistral 24B Venice Edition, 128k context.",
    tag: "uncensored",
  },
  {
    id: "deepseek-v4-1-flash-1017-uncensored",
    label: "DeepSeek V4.1 Flash Uncensored",
    modality: "chat",
    provider: "venice",
    blurb: "Abliterated DeepSeek V4.1 Flash — vision, code and reasoning, 1M context.",
    tag: "uncensored",
  },
  {
    id: "deepseek-v4-1-flash-1214-unrestricted",
    label: "DeepSeek V4.1 1214 Unrestricted",
    modality: "chat",
    provider: "venice",
    blurb: "OBLITERATUS build. Cheapest uncensored vision model, 1M context.",
    tag: "uncensored",
  },
  {
    id: "glm-5-3-flash-uncensored",
    label: "GLM 5.3 Flash Uncensored",
    modality: "chat",
    provider: "venice",
    blurb: "Abliterated GLM 5.3 Flash for coding and agents. Vision, 1M context.",
    tag: "uncensored",
  },
  {
    id: "abliteration-abliterated-model-large-flash-v2",
    label: "Abliterated Large Flash v2",
    modality: "chat",
    provider: "venice",
    blurb: "Abliteration AI multimodal model — images, code, reasoning, 1M context.",
    tag: "abliterated",
  },
  {
    id: "abliteration-abliterated-model-large-v2",
    label: "Abliterated Large V2",
    modality: "chat",
    provider: "venice",
    blurb: "Abliteration AI reasoning model with always-on deep thinking, 1M context.",
    tag: "abliterated",
  },
  {
    id: "obliteratus-kimi-k3-1-pro",
    label: "Obliteratus Kimi K3.1 Pro",
    modality: "chat",
    provider: "venice",
    blurb: "Uncensored Kimi K3.1 Pro for long-horizon coding and agentic work.",
    tag: "uncensored",
  },
  {
    id: "venice-uncensored-role-play",
    label: "Venice Role Play Uncensored",
    modality: "chat",
    provider: "venice",
    blurb: "Tuned for immersive roleplay and open-ended creative writing, 128k.",
    tag: "uncensored",
  },
  {
    id: "NousResearch/Hermes-4-405B",
    label: "Hermes 4 · 405B",
    modality: "chat",
    provider: "huggingface",
    blurb: "Large open model with a neutral, low-refusal style.",
    tag: "hosted",
  },
  {
    id: "Qwen/Qwen3-235B-A22B-Instruct-2507",
    label: "Qwen3 · 235B",
    modality: "chat",
    provider: "huggingface",
    blurb: "Strong multilingual reasoning and long-form writing.",
    tag: "hosted",
  },
  // --- Open-weight uncensored (Chutes) -----------------------------------
  // Verified against GET https://llm.chutes.ai/v1/models. These are the actual
  // abliterated open weights, not a filtered stock model.
  {
    id: "dealignai/DeepSeek-V4.1-Flash-1214-UNCENSORED-TEE",
    label: "DeepSeek V4.1 Flash 1214 Uncensored",
    modality: "chat",
    provider: "chutes",
    blurb: "Abliterated DeepSeek V4.1 Flash with vision, 1M context. Runs on Chutes.",
    tag: "abliterated",
  },
  {
    id: "dealignai/GLM-5.3-Flash-UNCENSORED-TEE",
    label: "GLM 5.3 Flash Uncensored",
    modality: "chat",
    provider: "chutes",
    blurb: "Abliterated GLM 5.3 Flash for coding and agents. Runs on Chutes.",
    tag: "abliterated",
  },
  {
    id: "orcarouter/Qwen3.8-27B-Uncensored-TEE",
    label: "Qwen3.8 27B Uncensored",
    modality: "chat",
    provider: "chutes",
    blurb: "Uncensored Qwen3.8 27B for general chat and roleplay. Runs on Chutes.",
    tag: "uncensored",
  },
  {
    id: "coder3101/gemma-4-31B-it-heretic-TEE",
    label: "Gemma 4 31B Heretic",
    modality: "chat",
    provider: "chutes",
    blurb: "Refusal-ablated (heretic) Gemma 4 31B for creative and technical work.",
    tag: "abliterated",
  },

  // --- Open-weight uncensored (OpenRouter) -------------------------------
  {
    id: "cognitivecomputations/dolphin-mistral-24b-venice-edition",
    label: "Dolphin Mistral 24B Venice",
    modality: "chat",
    provider: "openrouter",
    blurb: "The real Dolphin Venice uncensored weights — open-ended chat and roleplay.",
    tag: "uncensored",
  },

  // --- Self-hosted (needs a GPU endpoint) --------------------------------
  {
    id: "huihui-ai/DeepSeek-R1-Distill-Qwen-32B-abliterated",
    label: "DeepSeek R1 32B abliterated",
    modality: "chat",
    provider: "local",
    blurb: "Exact abliterated weights. Needs your own vLLM/Ollama GPU endpoint — not served by any shared key.",
    tag: "self-host",
  },

  // --- Image ------------------------------------------------------------
  {
    id: "black-forest-labs/FLUX.1-schnell",
    label: "FLUX.1 schnell",
    modality: "image",
    provider: "huggingface",
    blurb: "Runs now via free Sana fallback. Add a Hugging Face key in Connectors for exact FLUX.",
    tag: "image",
  },
  {
    id: "stabilityai/stable-diffusion-xl-base-1.0",
    label: "Stable Diffusion XL",
    modality: "image",
    provider: "huggingface",
    blurb: "Runs now via free Sana fallback. Add a Hugging Face key in Connectors for exact SDXL.",
    tag: "image",
  },
  {
    id: "black-forest-labs/FLUX.1-dev",
    label: "FLUX.1 dev",
    modality: "image",
    provider: "huggingface",
    blurb: "Runs now via free Sana fallback. Add a Hugging Face key in Connectors for exact FLUX dev.",
    tag: "image",
  },

  // --- Video ------------------------------------------------------------
  {
    id: "Wan-AI/Wan2.2-T2V-A14B",
    label: "Wan 2.2 / Animated Video",
    modality: "video",
    provider: "free",
    blurb: "Runs now as animated video from a generated frame. Add a Pollinations key in Connectors for real Wan/Seedance text-to-video.",
    tag: "video",
  },
  {
    id: "tencent/HunyuanVideo",
    label: "HunyuanVideo",
    modality: "video",
    provider: "free",
    blurb: "Runs now as animated video from a generated frame. Add a Pollinations key in Connectors for real Wan/Seedance text-to-video.",
    tag: "video",
  },
  {
    id: "Lightricks/LTX-Video",
    label: "LTX-Video",
    modality: "video",
    provider: "free",
    blurb: "Runs now as animated video from a generated frame. Add a Pollinations key in Connectors for real Wan/Seedance text-to-video.",
    tag: "video",
  },
] as const;

/** Only the chat models, in display order. */
export function chatModels(): ModelDefinition[] {
  return MODEL_CATALOG.filter((m) => m.modality === "chat");
}

export function imageModels(): ModelDefinition[] {
  return MODEL_CATALOG.filter((m) => m.modality === "image");
}

export function findModel(id: string): ModelDefinition | null {
  return MODEL_CATALOG.find((m) => m.id === id) ?? null;
}

export const MODALITY_LABEL: Record<ModelModality, string> = {
  chat: "Chat",
  image: "Images",
  video: "Video",
};
