import "server-only";
import type { ModelOption } from "./model-catalog";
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

  if (model.provider === "local") {
    const endpoint = envValue("OLLAMA_URL");
    if (!endpoint) {
      throw new ModelUnavailableError(
        `${model.label} needs a GPU runtime. Start vLLM/Ollama on a GPU host and set OLLAMA_URL to its OpenAI-compatible endpoint.`,
        "MODEL_LOCAL_ONLY",
      );
    }
    return {
      baseUrl: ollamaBaseUrl(endpoint),
      apiKey: envValue("OLLAMA_API_KEY") || "ollama",
      model: envValue("OLLAMA_MODEL") || OLLAMA_ALIASES[model.id] || model.id,
    };
  }

  throw new ModelUnavailableError(
    `${model.label} is a local model. It needs llama.cpp or Ollama running next to the app — hosted deployment can't serve it.`,
    "MODEL_LOCAL_ONLY",
  );
}
