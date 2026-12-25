import "server-only";
import { MY_1214_ID, OWN_HOST_ID, type ModelOption } from "./model-catalog";
import { envValue } from "./env";

/**
 * Resolves a catalogue model to the HTTP target that can serve a streaming
 * chat completion. Both Ideavo and Hugging Face expose an OpenAI-compatible
 * `/chat/completions`, so one code path drives both. Local-only models are
 * rejected here because they need a runtime this server does not host.
 */
export interface ChatTarget {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Engine disclosure, e.g. "own-host" for our own Ollama gateway. */
  engine?: string;
  /** Human disclosure label, e.g. "Own host · <served model>". */
  label?: string;
  /** Upstream timeout; own-host CPU inference needs a long one. */
  timeoutMs?: number;
}

export class ModelUnavailableError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

const HF_ROUTER = "https://router.huggingface.co/v1";

/**
 * Local map from a catalogue HF repo id to the Ollama tag `pull.sh` creates.
 * OLLAMA_MODEL overrides it for a single custom endpoint.
 */
const OLLAMA_ALIASES: Record<string, string> = {
  "huihui-ai/DeepSeek-R1-Distill-Qwen-32B-abliterated":
    "huihui_ai/deepseek-r1-abliterated:32b",
  "huihui-ai/Qwen2.5-32B-Instruct-abliterated":
    "huihui_ai/qwen2.5-abliterate:32b",
  "huihui-ai/Qwen2.5-Coder-32B-Instruct-abliterated":
    "huihui_ai/qwen2.5-coder-abliterate:32b",
};

function ollamaBaseUrl(raw: string) {
  const url = raw.trim().replace(/\/+$/, "");
  return /\/v1$/.test(url) ? url : `${url}/v1`;
}

/**
 * Own-host (gen-x Ollama behind our gateway). No provider key, no pay:
 * the token is our own invented gateway token. Both env spellings work so
 * one seated set serves Anthony, FreeChat and ASI:
 *   OWN_OLLAMA_BASE_URL / OWN_OLLAMA_MODEL / OWN_GATEWAY_TOKEN
 *   OLLAMA_URL          / OLLAMA_MODEL      / OLLAMA_API_KEY
 * Honest label: the seated 9B is NOT the 763B 1214 Uncensored weights.
 */
export const OWN_HOST_ENGINE = "own-host";
export const OWN_HOST_DEFAULT_MODEL =
  "eriktonon/deepseek-v4.1-flash-1017:latest";

export function ownHostBaseUrlRaw(): string {
  return envValue("OLLAMA_URL") || envValue("OWN_OLLAMA_BASE_URL") || "";
}

export function ownHostModel(): string {
  return (
    envValue("OLLAMA_MODEL") ||
    envValue("OWN_OLLAMA_MODEL") ||
    OWN_HOST_DEFAULT_MODEL
  );
}

/** Anthony's own 1214 Uncensored endpoint. Auto/default #1 when seated. */
export const MY_1214_ENGINE = "my-1214";
export const MY_1214_DEFAULT_MODEL = "deepseek-v4.1-flash-1214-uncensored";
export const MY_UNCENSORED_NOT_ANSWERING = "MY UNCENSORED MODEL NOT ANSWERING";

export function my1214BaseUrlRaw(): string {
  return envValue("MY_1214_BASE_URL") || "";
}
export function my1214Model(): string {
  return envValue("MY_1214_MODEL") || MY_1214_DEFAULT_MODEL;
}
export function my1214Seated(): boolean {
  return Boolean(my1214BaseUrlRaw());
}
export function my1214Status() {
  const seated = my1214Seated();
  return {
    seated,
    needsHost: !seated,
    engine: MY_1214_ENGINE,
    model: my1214Model(),
    envNames: ["MY_1214_BASE_URL", "MY_1214_MODEL", "MY_1214_TOKEN"],
  };
}

/** Auto/default disclosure: my models only, in order, no fallback. */
export function autoModelStatus() {
  const my = my1214Status();
  const own = ownHostStatus();
  const active = my.seated
    ? { engine: my.engine, servedModel: my.model, modelId: MY_1214_ID }
    : own.seated
      ? { engine: own.engine, servedModel: own.model, modelId: OWN_HOST_ID }
      : null;
  return {
    order: [MY_1214_ID, OWN_HOST_ID],
    engine: active?.engine ?? null,
    servedModel: active?.servedModel ?? null,
    modelId: active?.modelId ?? null,
    status: active ? "seated" : "not-seated",
    message: active
      ? `Auto/default: ${active.engine} · ${active.servedModel} (seated; answering is proven only by a chat receipt). No commercial/free fallback.`
      : `${MY_UNCENSORED_NOT_ANSWERING} — seat MY_1214_BASE_URL/MY_1214_MODEL/MY_1214_TOKEN, or OWN_OLLAMA_*/OLLAMA_* for the gen-x 9B. No commercial/free fallback.`,
    my1214: my,
    ownHost: own,
  };
}

export function ownHostSeated(): boolean {
  return Boolean(ownHostBaseUrlRaw());
}

export function ownHostStatus() {
  const seated = ownHostSeated();
  return {
    seated,
    needsHost: !seated,
    engine: OWN_HOST_ENGINE,
    model: ownHostModel(),
    envNames: [
      "OWN_OLLAMA_BASE_URL",
      "OWN_OLLAMA_MODEL",
      "OWN_GATEWAY_TOKEN",
      "OWN_OLLAMA_TOKEN",
      "OLLAMA_URL",
      "OLLAMA_MODEL",
      "OLLAMA_API_KEY",
      "OLLAMA_TOKEN",
    ],
  };
}

export function getHfToken() {
  return (
    envValue("HUGGINGFACE_API_KEY") ||
    envValue("HF_TOKEN") ||
    ""
  );
}

export function resolveChatTarget(model: ModelOption): ChatTarget {
  if (model.provider === "ideavo") {
    const apiKey = envValue("IDEAVO_API_KEY");
    if (!apiKey) {
      throw new ModelUnavailableError(
        "The default chat model needs IDEAVO_API_KEY in the environment.",
        "LLM_NOT_CONFIGURED",
      );
    }
    return {
      baseUrl: envValue("IDEAVO_BASE_URL") || "https://pulse.ideavo.ai/v1",
      apiKey,
      model: model.id,
    };
  }

  if (model.provider === "huggingface") {
    const apiKey = getHfToken();
    if (!apiKey) {
      throw new ModelUnavailableError(
        `${model.label} needs a Hugging Face token. Add HUGGINGFACE_API_KEY to the environment.`,
        "MODEL_NEEDS_KEY",
      );
    }
    return {
      baseUrl: envValue("HF_ROUTER_URL") || HF_ROUTER,
      apiKey,
      model: model.id,
    };
  }

  if (model.provider === "openuncensored") {
    const apiKey = envValue("OPENUNCENSORED_API_KEY");
    if (!apiKey) {
      throw new ModelUnavailableError(
        `${model.label} runs on OpenUncensored. Add OPENUNCENSORED_API_KEY to the environment.`,
        "MODEL_NEEDS_KEY",
      );
    }
    return {
      baseUrl: envValue("OPENUNCENSORED_BASE_URL") || "https://api.openuncensored.com/v1",
      apiKey,
      model: envValue("OPENUNCENSORED_MODEL") || model.id,
    };
  }

  if (model.provider === "chutes") {
    const apiKey = envValue("CHUTES_API_KEY");
    if (!apiKey) {
      throw new ModelUnavailableError(
        `${model.label} runs on Chutes. Add CHUTES_API_KEY to the environment or paste a key in Connectors → Chutes.`,
        "MODEL_NEEDS_KEY",
      );
    }
    return {
      baseUrl: envValue("CHUTES_BASE_URL") || "https://llm.chutes.ai/v1",
      apiKey,
      model: model.id,
    };
  }

  if (model.provider === "openrouter") {
    const apiKey = envValue("OPENROUTER_API_KEY");
    if (!apiKey) {
      throw new ModelUnavailableError(
        `${model.label} runs on OpenRouter. Add OPENROUTER_API_KEY to the environment or paste a key in Connectors → OpenRouter.`,
        "MODEL_NEEDS_KEY",
      );
    }
    return {
      baseUrl: envValue("OPENROUTER_BASE_URL") || "https://openrouter.ai/api/v1",
      apiKey,
      model: model.id,
    };
  }

  if (model.provider === "free") {
    throw new ModelUnavailableError(
      `${model.label} is served by the public free fallback, not the OpenAI-compatible router.`,
      "MODEL_FREE_FALLBACK",
    );
  }

  if (model.id === MY_1214_ID) {
    const endpoint = my1214BaseUrlRaw();
    if (!endpoint) {
      throw new ModelUnavailableError(
        `${MY_UNCENSORED_NOT_ANSWERING} — My 1214 Uncensored needs MY_1214_BASE_URL + MY_1214_MODEL + MY_1214_TOKEN seated. No commercial/free fallback.`,
        "MY_UNCENSORED_NOT_ANSWERING",
      );
    }
    const servedModel = my1214Model();
    return {
      baseUrl: ollamaBaseUrl(endpoint),
      apiKey: envValue("MY_1214_TOKEN") || "my-1214",
      model: servedModel,
      engine: MY_1214_ENGINE,
      label: `My 1214 Uncensored · ${servedModel}`,
      timeoutMs: 110_000,
    };
  }

  if (model.provider === "local") {
    const endpoint = ownHostBaseUrlRaw();
    if (!endpoint) {
      throw new ModelUnavailableError(
        `${model.label} needs our own host seated. Set OWN_OLLAMA_BASE_URL (or OLLAMA_URL) to the own-host gateway OpenAI-compatible endpoint, plus OWN_GATEWAY_TOKEN (or OLLAMA_API_KEY).`,
        "MODEL_LOCAL_ONLY",
      );
    }
    const servedModel =
      envValue("OLLAMA_MODEL") ||
      envValue("OWN_OLLAMA_MODEL") ||
      OLLAMA_ALIASES[model.id] ||
      (model.id === OWN_HOST_ID ? OWN_HOST_DEFAULT_MODEL : model.id);
    return {
      baseUrl: ollamaBaseUrl(endpoint),
      apiKey:
        envValue("OLLAMA_API_KEY") ||
        envValue("OLLAMA_TOKEN") ||
        envValue("OWN_GATEWAY_TOKEN") ||
        envValue("OWN_OLLAMA_TOKEN") ||
        "ollama",
      model: servedModel,
      engine: OWN_HOST_ENGINE,
      label: `Own host · ${servedModel}`,
      // CPU-slow own host: long timeout, streamed (route maxDuration=120).
      timeoutMs: 110_000,
    };
  }

  throw new ModelUnavailableError(
    `${model.label} is a local model. It needs llama.cpp or Ollama running next to the app — hosted deployment can't serve it.`,
    "MODEL_LOCAL_ONLY",
  );
}
