import "server-only";

const ROUTER = "https://router.huggingface.co";

const IMAGE_MODELS = (
  process.env.HF_IMAGE_MODELS ??
  "black-forest-labs/FLUX.1-schnell,stabilityai/stable-diffusion-xl-base-1.0"
)
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);

export function getHfToken() {
  return (
    process.env.HUGGINGFACE_API_KEY?.trim() ||
    process.env.HF_TOKEN?.trim() ||
    ""
  );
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

async function tryRouter(
  model: string,
  prompt: string,
  size: number,
  token: string,
) {
  const response = await fetch(`${ROUTER}/v1/images/generations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      response_format: "b64_json",
      width: size,
      height: size,
      num_inference_steps: 4,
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

async function tryInferenceApi(
  model: string,
  prompt: string,
  size: number,
  token: string,
) {
  const response = await fetch(`${ROUTER}/hf-inference/models/${model}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "image/png",
    },
    body: JSON.stringify({
      inputs: prompt,
      parameters: { width: size, height: size },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || `HTTP ${response.status}`);
  }

  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(payload?.error ?? "The model returned JSON, not an image.");
  }

  return toDataUrl(await response.arrayBuffer(), contentType);
}

export async function generateImage(
  prompt: string,
  size = 1024,
): Promise<GeneratedImage> {
  const token = getHfToken();
  if (!token) {
    throw new Error(
      "Image generation needs a Hugging Face token. Add HUGGINGFACE_API_KEY to .env and restart the server.",
    );
  }

  const cleanPrompt = prompt.slice(0, 1500);
  const errors: string[] = [];

  for (const model of IMAGE_MODELS) {
    for (const attempt of [tryRouter, tryInferenceApi]) {
      try {
        const dataUrl = await attempt(model, cleanPrompt, size, token);
        return { dataUrl, model, width: size, height: size };
      } catch (error) {
        errors.push(`${model}: ${(error as Error).message}`);
      }
    }
  }

  throw new Error(
    errors.length > 0
      ? `No image model could run. ${errors[0]}`
      : "No image model is configured.",
  );
}

export function getMediaConfig() {
  return {
    imageReady: Boolean(getHfToken()),
    imageModels: IMAGE_MODELS,
    videoReady: false,
  };
}
