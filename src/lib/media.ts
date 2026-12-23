import "server-only";
import { envValue } from "./env";
import { getConnectorKey } from "./connectors-vault";

/**
 * Image generation chain, benchmarked Dec 22 2026 (same prompts):
 * 1. Hugging Face token: FLUX.1-schnell / FLUX.1-dev / SDXL / RealVisXL
 *    (best quality route; free read token, rate-limited)
 * 2. Pollinations API key: uncensored-image-v2 / anima / FLUX.1.1 Pro /
 *    Z-Image Turbo / FLUX.1 Schnell (gen.pollinations.ai, 401 without key)
 * 3. Cloudflare Workers AI: FLUX.1 Schnell (~170/day free neurons)
 * 4. NVIDIA NIM key: FLUX.1 Schnell
 * 5. Keyless Pollinations Classic Sana (768px, 1 image/45s per network,
 *    402 FREE_LIMIT under load — retried with backoff)
 * 6. AI Horde anonymous SDXL (community GPUs, queue can be minutes)
 * Adults only: callers must enforce the 18+ gate; prompts asking for
 * minors are rejected here as a backstop.
 */

const ROUTER = "https://router.huggingface.co";

const IMAGE_MODELS = (
  envValue("HF_IMAGE_MODELS") ||
  "black-forest-labs/FLUX.1-schnell,black-forest-labs/FLUX.1-dev,stabilityai/stable-diffusion-xl-base-1.0,SG161222/RealVisXL_V5.0"
)
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);

const POLLINATIONS_MODELS = (
  envValue("POLLINATIONS_IMAGE_MODELS") ||
  "community/vendouple/uncensored-image-v2,community/vendouple/anima,black-forest-labs/flux.1.1-pro,tongyi-mai/z-image-turbo,black-forest-labs/flux.1-schnell"
)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

function orderedImageModels(preferred?: string) {
  if (!preferred) return IMAGE_MODELS;
  const rest = IMAGE_MODELS.filter((model) => model !== preferred);
  return [preferred, ...rest];
}

export function getHfToken() {
  return envValue("HUGGINGFACE_API_KEY") || envValue("HF_TOKEN") || "";
}

export interface GeneratedImage {
  dataUrl: string;
  model: string;
  width: number;
  height: number;
}

function toDataUrl(buffer: ArrayBuffer, contentType: string | null) {
  const type = contentType?.startsWith("image/") ? contentType : "image/png";
  const base64 = Buffer.from(buffer).toString("base64");
  return `data:${type};base64,${base64}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tryRouter(model: string, prompt: string, size: number, token: string) {
  const response = await fetch(`${ROUTER}/v1/images/generations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      response_format: "b64_json",
      width: size,
      height: size,
      num_inference_steps: model.toLowerCase().includes("schnell") ? 4 : 28,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || `HTTP ${response.status}`);
  }
  const payload = (await response.json().catch(() => null)) as {
    data?: { b64_json?: string; url?: string }[];
  } | null;
  const entry = payload?.data?.[0];
  if (entry?.b64_json) return `data:image/png;base64,${entry.b64_json}`;
  if (entry?.url) return entry.url;
  throw new Error("The model returned no image.");
}

async function tryInferenceApi(model: string, prompt: string, size: number, token: string) {
  const response = await fetch(`${ROUTER}/hf-inference/models/${model}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "image/png",
    },
    body: JSON.stringify({ inputs: prompt, parameters: { width: size, height: size } }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || `HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "The model returned JSON, not an image.");
  }
  return toDataUrl(await response.arrayBuffer(), contentType);
}

async function tryPollinationsKey(prompt: string, size: number, key: string): Promise<GeneratedImage> {
  const errors: string[] = [];
  for (const model of POLLINATIONS_MODELS) {
    try {
      const url =
        "https://gen.pollinations.ai/image/" +
        encodeURIComponent(prompt) +
        `?model=${encodeURIComponent(model)}&width=${size}&height=${size}&seed=${Date.now() % 100000}&nologo=true`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const ct = response.headers.get("content-type");
      if (!ct?.startsWith("image/")) throw new Error("no image returned");
      return { dataUrl: toDataUrl(await response.arrayBuffer(), ct), model: `${model} (Pollinations)`, width: size, height: size };
    } catch (e) {
      errors.push(`${model}: ${(e as Error).message}`);
    }
  }
  throw new Error(errors[0] || "Pollinations key route failed");
}

async function tryCloudflare(prompt: string, size: number): Promise<GeneratedImage> {
  const account = envValue("CLOUDFLARE_ACCOUNT_ID");
  const token = envValue("CLOUDFLARE_API_TOKEN") || (await getConnectorKey("cloudflare").catch(() => null)) || "";
  if (!account || !token) throw new Error("Cloudflare not configured");
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, steps: 4 }),
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error(`Cloudflare HTTP ${response.status}`);
  const payload = (await response.json().catch(() => null)) as { result?: { image?: string } } | null;
  if (!payload?.result?.image) throw new Error("Cloudflare returned no image");
  return { dataUrl: `data:image/png;base64,${payload.result.image}`, model: "FLUX.1 Schnell (Cloudflare)", width: size, height: size };
}

async function tryNvidia(prompt: string, size: number): Promise<GeneratedImage> {
  const key = envValue("NVIDIA_API_KEY") || (await getConnectorKey("nvidia").catch(() => null)) || "";
  if (!key) throw new Error("NVIDIA not configured");
  const response = await fetch("https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ prompt, width: size, height: size, steps: 4, seed: Date.now() % 100000 }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`NVIDIA HTTP ${response.status}`);
  const payload = (await response.json().catch(() => null)) as { artifacts?: { base64?: string }[] } | null;
  const b64 = payload?.artifacts?.[0]?.base64;
  if (!b64) throw new Error("NVIDIA returned no image");
  return { dataUrl: `data:image/png;base64,${b64}`, model: "FLUX.1 Schnell (NVIDIA)", width: size, height: size };
}

async function generateFreeImage(prompt: string, size: number): Promise<GeneratedImage> {
  const dim = Math.min(size, 768);
  let lastError = "";
  // Classic Sana: 1 image / 45s per network, 402 FREE_LIMIT with a
  // "Retry after Ns" hint — wait exactly that long, then retry. Flux/turbo
  // classic models share the same network window, so they are later attempts.
  const models = ["sana", "sana", "flux", "turbo"];
  for (let attempt = 0; attempt < models.length; attempt++) {
    const model = models[attempt];
    const url =
      "https://image.pollinations.ai/prompt/" +
      encodeURIComponent(prompt) +
      `?model=${model}&width=${dim}&height=${dim}&nologo=true&enhance=true&referrer=anthonyuncensored.com&seed=${(Date.now() + attempt * 7919) % 100000}`;
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType?.startsWith("image/")) {
          return { dataUrl: toDataUrl(await response.arrayBuffer(), contentType), model: `${model} (free public)`, width: dim, height: dim };
        }
        lastError = "Free image model returned no image";
      } else {
        const body = await response.text().catch(() => "");
        lastError = `Free image model returned ${response.status}`;
        if (response.status === 402 && attempt < models.length - 1) {
          const m = body.match(/Retry after\s*(\d+)s/i);
          const wait = Math.min(50000, ((m ? parseInt(m[1], 10) : 20) + 2) * 1000);
          await sleep(wait);
          continue;
        }
        if (response.status >= 500 && attempt < models.length - 1) { await sleep(3000); continue; }
        break;
      }
    } catch (e) {
      lastError = (e as Error).message;
      if (attempt < models.length - 1) await sleep(3000);
    }
  }
  throw new Error(lastError);
}

async function tryAiHorde(prompt: string, size: number): Promise<GeneratedImage> {
  const key = envValue("AI_HORDE_API_KEY") || "0000000000";
  const dim = Math.min(size, 512);
  const submit = await fetch("https://aihorde.net/api/v2/generate/async", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key, "Client-Agent": "AnthonyUncensored:1.0:image" },
    body: JSON.stringify({
      prompt,
      params: { width: dim, height: dim, steps: 20, cfg_scale: 7 },
      nsfw: true,
      censor_nsfw: false,
      r2: true,
    }),
    cache: "no-store",
  });
  if (!submit.ok) throw new Error(`AI Horde HTTP ${submit.status}`);
  const { id } = (await submit.json()) as { id: string };
  for (let i = 0; i < 24; i++) {
    await sleep(5000);
    const check = await fetch(`https://aihorde.net/api/v2/generate/check/${id}`, { cache: "no-store" });
    const state = (await check.json().catch(() => ({}))) as { done?: boolean; faulted?: boolean };
    if (state.faulted) throw new Error("AI Horde job faulted");
    if (state.done) break;
    if (i === 23) throw new Error("AI Horde queue timeout");
  }
  const status = await fetch(`https://aihorde.net/api/v2/generate/status/${id}`, { cache: "no-store" });
  const payload = (await status.json()) as { generations?: { img?: string; model?: string }[] };
  const gen = payload.generations?.[0];
  if (!gen?.img) throw new Error("AI Horde returned no image");
  if (gen.img.startsWith("http")) {
    const img = await fetch(gen.img, { cache: "no-store" });
    return { dataUrl: toDataUrl(await img.arrayBuffer(), img.headers.get("content-type")), model: `${gen.model || "SDXL"} (AI Horde)`, width: dim, height: dim };
  }
  return { dataUrl: `data:image/webp;base64,${gen.img}`, model: `${gen.model || "SDXL"} (AI Horde)`, width: dim, height: dim };
}

export async function generateImage(prompt: string, size = 1024, model?: string): Promise<GeneratedImage> {
  const cleanPrompt = prompt.slice(0, 1500);
  if (/\b(child|children|kid|kids|minor|underage|teen|teenager|young girl|young boy|loli|shota)\b/i.test(cleanPrompt)) {
    throw new Error("Image prompts must be adults only (18+).");
  }
  const errors: string[] = [];

  const token = getHfToken() || (await getConnectorKey("hugging-face").catch(() => null)) || "";
  if (token) {
    for (const candidate of orderedImageModels(model)) {
      for (const attempt of [tryRouter, tryInferenceApi]) {
        try {
          const dataUrl = await attempt(candidate, cleanPrompt, size, token);
          return { dataUrl, model: candidate, width: size, height: size };
        } catch (error) {
          errors.push(`${candidate}: ${(error as Error).message}`);
        }
      }
    }
  }

  const pollKey = envValue("POLLINATIONS_API_KEY") || (await getConnectorKey("pollinations").catch(() => null)) || "";
  if (pollKey) {
    try {
      return await tryPollinationsKey(cleanPrompt, size, pollKey);
    } catch (e) {
      errors.push(`pollinations: ${(e as Error).message}`);
    }
  }

  for (const route of [tryCloudflare, tryNvidia]) {
    try {
      return await route(cleanPrompt, size);
    } catch (e) {
      const msg = (e as Error).message;
      if (!msg.includes("not configured")) errors.push(msg);
    }
  }

  try {
    return await generateFreeImage(cleanPrompt, size);
  } catch (error) {
    errors.push(`free image model: ${(error as Error).message}`);
  }

  try {
    return await tryAiHorde(cleanPrompt, size);
  } catch (error) {
    errors.push(`ai horde: ${(error as Error).message}`);
  }

  throw new Error(errors.length > 0 ? `No image model could run. ${errors[0]}` : "No image model is configured.");
}

export interface GeneratedVideo {
  /** mp4/webm data URL for real video models; image data URL for animated fallback. */
  dataUrl: string;
  model: string;
  /** true when src is a still frame the client animates (Ken Burns + motion). */
  animated: boolean;
}

const VIDEO_MODELS = (
  envValue("POLLINATIONS_VIDEO_MODELS") ||
  "alibaba/wan-2.2-fast,bytedance/seedance-1-pro-fast,alibaba/wan-2.6,lightricks/ltx-2.5-fast"
).split(",").map((m) => m.trim()).filter(Boolean);

/**
 * Video route, built Dec 22: real text-to-video via Pollinations
 * (Wan/Seedance/LTX, paid-only models) when a Pollinations key is seated
 * in env/connectors; otherwise a working animated-video fallback — a
 * generated Sana/FLUX frame the client plays as a motion video and can
 * record/download as WebM/MP4. Never a dead "needs GPU" refusal.
 */
export async function generateVideo(prompt: string, duration = 5): Promise<GeneratedVideo> {
  const cleanPrompt = prompt.slice(0, 1200);
  if (/\b(child|children|kid|kids|minor|underage|teen|teenager|young girl|young boy|loli|shota)\b/i.test(cleanPrompt)) {
    throw new Error("Video prompts must be adults only (18+).");
  }
  const key = envValue("POLLINATIONS_API_KEY") || (await getConnectorKey("pollinations").catch(() => null)) || "";
  const errors: string[] = [];
  if (key) {
    for (const model of VIDEO_MODELS) {
      try {
        const url = "https://gen.pollinations.ai/video/" + encodeURIComponent(cleanPrompt) +
          `?model=${encodeURIComponent(model)}&duration=${duration}`;
        const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const ct = response.headers.get("content-type") || "video/mp4";
        if (!ct.startsWith("video/")) throw new Error("no video returned");
        const buf = await response.arrayBuffer();
        if (buf.byteLength > 24 * 1024 * 1024) throw new Error("video too large to inline");
        return { dataUrl: `data:${ct};base64,${Buffer.from(buf).toString("base64")}`, model: `${model} (Pollinations)`, animated: false };
      } catch (e) { errors.push(`${model}: ${(e as Error).message}`); }
    }
  }
  const frame = await generateImage(cleanPrompt + ", cinematic still frame, dramatic lighting, high detail", 768);
  return {
    dataUrl: frame.dataUrl,
    model: `Animated video (${frame.model} frame + motion${key ? "; real video models failed: " + errors[0] : "; add a Pollinations key in Connectors for Wan/Seedance"})`,
    animated: true,
  };
}

export function getMediaConfig() {
  return {
    imageReady: true,
    imageModels: [...IMAGE_MODELS, ...POLLINATIONS_MODELS, "sana (free public)", "AI Horde (anonymous)"],
    videoReady: true,
    videoModels: [...VIDEO_MODELS, "Animated video (Sana frame + motion)"],
  };
}
