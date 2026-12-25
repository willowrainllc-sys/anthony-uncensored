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
  | "openuncensored"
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
  /** Engine that will actually serve this entry, when known (e.g. own-host). */
  engine?: string;
  /** Exact served model name on that engine, when it differs from id. */
  servedModel?: string;
  /** True when this entry is the "Auto" router. */
  auto?: boolean;
}

export const AUTO_ID = "auto";

/** Catalogue id for Anthony's own 1214 Uncensored endpoint (MY_1214_* env). */
export const MY_1214_ID = "my-1214/deepseek-v4.1-flash-1214-uncensored";

/** Catalogue id for our own-hosted Ollama model (gen-x gateway). */
export const OWN_HOST_ID = "own-host/eriktonon-deepseek-v4.1-flash-1017";

/**
 * Auto is not a model, it is a router: the server inspects the last message and
 * picks the best ready model for the job (code/chat vs. image vs. video).
 */
export const AUTO_MODEL: ModelOption = {
  id: AUTO_ID,
  label: "Auto",
  modality: "chat",
  provider: "local",
  blurb: "My uncensored models only: MY_1214_* first when seated, then own-host Ollama (gen-x) 9B. No commercial/free fallback — if neither answers: MY UNCENSORED MODEL NOT ANSWERING.",
  status: "ready",
  auto: true,
};

export const MODEL_CATALOG: readonly ModelDefinition[] = [
  // --- Chat: Auto #1 when seated (Anthony's own 1214 endpoint) ----------
  {
    id: MY_1214_ID,
    label: "My 1214 Uncensored",
    modality: "chat",
    provider: "local",
    blurb: "Auto/default #1 when seated. Anthony's own 1214 Uncensored endpoint via MY_1214_BASE_URL + MY_1214_MODEL + MY_1214_TOKEN. Not seated = not answering; no commercial/free fallback.",
    tag: "my-1214",
  },
  // --- Chat: Auto #2 when seated (own host, no provider key) -------------
  {
    id: OWN_HOST_ID,
    label: "Own host · DeepSeek V4.1 Flash 1017 (9B)",
    modality: "chat",
    provider: "local",
    blurb: "Auto/default #2 when seated (after MY_1214_*). Our own host serving eriktonon/deepseek-v4.1-flash-1017:latest (9B) — not the 763B 1214 Uncensored weights. Needs OWN_OLLAMA_BASE_URL + OWN_GATEWAY_TOKEN seated (or OLLAMA_URL/OLLAMA_API_KEY).",
    tag: "own-host",
  },
  // --- Chat: provider-key uncensored (only if a key is ever seated) ------
  {
    id: "deepseek-v4.1-flash-1214-uncensored",
    label: "DeepSeek V4.1 Flash 1214 Uncensored",
    modality: "chat",
    provider: "openuncensored",
    blurb: "Explicit pick only — never Auto/default, never a fallback. Abliterated DeepSeek V4.1 Flash 1214, 1M context. Runs on OpenUncensored.",
    tag: "uncensored",
  },
  // --- Chat -------------------------------------------------------------
  {
    id: "free/public-chat",
    label: "Free public chat",
    modality: "chat",
    provider: "free",
    blurb: "Explicit pick only — never Auto/default, never a fallback for my models. No API key needed; may queue at busy times.",
    tag: "free",
  },
  {
    id: "deepseek/deepseek-v4.1-flash-1017",
    label: "DeepSeek V4.1 Flash",
    modality: "chat",
    provider: "ideavo",
    blurb: "Explicit pick only — never Auto/default, never a fallback. Fast general chat and code via Ideavo.",
    tag: "uncensored",
  },

  {
    id: "NousResearch/Hermes-4-405B",
    label: "Hermes 4 · 405B",
    modality: "chat",
    provider: "huggingface",
    blurb: "Explicit pick only — Hugging Face is never Auto/default and never a fallback. Large open model with a neutral, low-refusal style.",
    tag: "hosted",
  },
  {
    id: "Qwen/Qwen3-235B-A22B-Instruct-2507",
    label: "Qwen3 · 235B",
    modality: "chat",
    provider: "huggingface",
    blurb: "Explicit pick only — Hugging Face is never Auto/default and never a fallback. Strong multilingual reasoning and long-form writing.",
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
    id: "thedrummer/cydonia-24b-v4.1",
    label: "Cydonia 24B",
    modality: "chat",
    provider: "openrouter",
    blurb: "Uncensored 24B open weights tuned for creative writing and roleplay.",
    tag: "uncensored",
  },
  {
    id: "sao10k/l3-lunaris-8b",
    label: "Lunaris 8B",
    modality: "chat",
    provider: "openrouter",
    blurb: "Fast uncensored 8B open weights — light, cheap general chat.",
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
  {
    id: "huihui-ai/Qwen2.5-32B-Instruct-abliterated",
    label: "Qwen2.5 32B abliterated",
    modality: "chat",
    provider: "local",
    blurb: "Exact abliterated weights via Ollama (huihui_ai/qwen2.5-abliterate:32b).",
    tag: "self-host",
  },
  {
    id: "huihui-ai/Qwen2.5-Coder-32B-Instruct-abliterated",
    label: "Qwen2.5 Coder 32B abliterated",
    modality: "chat",
    provider: "local",
    blurb: "Abliterated coding weights via Ollama (huihui_ai/qwen2.5-coder-abliterate:32b).",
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
