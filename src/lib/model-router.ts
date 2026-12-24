import "server-only";
import {
  AUTO_ID,
  AUTO_MODEL,
  MODEL_CATALOG,
  OWN_HOST_ID,
  type ModelModality,
  type ModelOption,
} from "./model-catalog";
import { envValue } from "./env";
import { detectMediaIntent } from "./media-intent";

/**
 * Server-side availability resolution. A model is only offered as "ready" when
 * the deployment can actually reach it:
 *   - ideavo models need IDEAVO_API_KEY
 *   - huggingface models need a Hugging Face token
 *   - local models are never "ready" on the server (they need a local runtime)
 * This keeps the picker honest: no option that a click would turn into an error.
 */
export function resolveModelOptions(): ModelOption[] {
  const openUncensoredReady = Boolean(envValue("OPENUNCENSORED_API_KEY"));
  const chutesReady = Boolean(envValue("CHUTES_API_KEY"));
  const openrouterReady = Boolean(envValue("OPENROUTER_API_KEY"));
  // Own-host seated via either env spelling (see llm.ts ownHostStatus).
  const ollamaReady = Boolean(
    envValue("OLLAMA_URL") || envValue("OWN_OLLAMA_BASE_URL"),
  );
  const ownHostModelName =
    envValue("OLLAMA_MODEL") ||
    envValue("OWN_OLLAMA_MODEL") ||
    "eriktonon/deepseek-v4.1-flash-1017:latest";

  return MODEL_CATALOG.map((model) => {
    let status: ModelOption["status"];
    if (model.provider === "openuncensored") {
      status = openUncensoredReady ? "ready" : "needs-key";
    } else if (model.provider === "chutes") {
      status = chutesReady ? "ready" : "needs-key";
    } else if (model.provider === "openrouter") {
      status = openrouterReady ? "ready" : "needs-key";
    } else if (model.modality === "video") {
      // Animated-video route runs keyless; Pollinations key unlocks Wan/Seedance.
      status = "ready";
    } else if (model.provider === "ideavo" || model.provider === "huggingface" || model.provider === "free") {
      // Keyless fallback chain (chat) and free Sana (images) run without keys;
      // a Hugging Face key in Connectors unlocks exact hosted models.
      status = "ready";
    } else if (model.provider === "local") {
      status = ollamaReady ? "ready" : "local";
    } else {
      status = "local";
    }
    if (model.id === OWN_HOST_ID) {
      return {
        ...model,
        status: ollamaReady ? "ready" : "local",
        engine: "own-host",
        servedModel: ownHostModelName,
        blurb: ollamaReady
          ? `Auto #1. Own host seated, serving ${ownHostModelName} (engine=own-host). Not the 763B 1214 Uncensored weights.`
          : model.blurb,
      };
    }
    return { ...model, status };
  });
}

export function defaultChatModelId() {
  return envValue("IDEAVO_MODEL") || "deepseek/deepseek-v4.1-flash-1017";
}

const CODE_HINTS =
  /\b(code|function|bug|error|stack|compile|typescript|javascript|python|sql|regex|refactor|api|class|component|test|script|debug|deploy|docker|git|terminal|powershell)\b/i;

export interface RouteDecision {
  /** The concrete model id to use, or null when the auto-router must fall back. */
  modelId: string | null;
  modality: ModelModality;
  /** Why the router chose this, for the UI badge. */
  reason: string;
}

/**
 * The "Auto" router. Given the user's latest message and the currently ready
 * options, choose the best fit. It prefers the configured Ideavo chat model for
 * text/code, flips to an image model for visual requests, and reports video
 * requests as unsupported on hosted inference (local only).
 */
export function routeAutoMessage(
  message: string,
  options: ModelOption[],
): RouteDecision {
  const ready = (modality: ModelModality) =>
    options.filter((o) => o.modality === modality && o.status === "ready");

  const intent = detectMediaIntent(message);
  if (intent === "video") {
    const video = ready("video")[0];
    return {
      modelId: video?.id ?? null,
      modality: "video",
      reason: "Chose video route (Wan/Seedance with key, animated fallback)",
    };
  }

  if (intent === "image") {
    const image = ready("image")[0];
    if (image) {
      return {
        modelId: image.id,
        modality: "image",
        reason: `Chose ${image.label} for the image request`,
      };
    }
  }

  const chats = ready("chat");
  if (chats.length > 0) {
    // Auto #1 period: OWN HOST first when seated (local is only "ready"
    // when OWN_OLLAMA_BASE_URL/OLLAMA_URL is seated — no provider key).
    // Then provider-key uncensored if ever seated, Ideavo, honest fallback.
    const pick = (special?: (c: ModelOption) => boolean) => {
      for (const provider of ["local", "openuncensored", "chutes", "ideavo", "openrouter", "huggingface", "free"] as const) {
        const group = chats.filter((c) => c.provider === provider);
        if (group.length === 0) continue;
        const ordered =
          provider === "local"
            ? [...group].sort(
                (a, b) =>
                  (a.id === OWN_HOST_ID ? -1 : 0) -
                  (b.id === OWN_HOST_ID ? -1 : 0),
              )
            : group;
        return (special && ordered.find(special)) ?? ordered[0];
      }
      return chats[0];
    };
    const reasonFor = (m: ModelOption, suffix = "") =>
      m.provider === "local"
        ? `Chose own-host ${m.servedModel ?? m.label} (engine=own-host)${suffix}`
        : `Chose ${m.label}${suffix}`;
    if (CODE_HINTS.test(message)) {
      const preferred = pick((c) => /deepseek|qwen/i.test(c.label));
      return {
        modelId: preferred.id,
        modality: "chat",
        reason: reasonFor(preferred, " for coding"),
      };
    }
    const preferred = pick();
    return {
      modelId: preferred.id,
      modality: "chat",
      reason: reasonFor(preferred),
    };
  }

  return { modelId: null, modality: "chat", reason: "No model is configured" };
}

/**
 * Validates a model id the client asked for and resolves it to the option the
 * server will run. Unknown ids fall back to the default chat model. Auto is
 * resolved separately by the caller (it needs the message).
 */
export function resolveRequestedModel(
  requested: string | undefined,
  options: ModelOption[],
): ModelOption | null {
  if (!requested || requested === AUTO_ID) return null;
  const match = options.find((o) => o.id === requested);
  if (!match) return null;
  if (match.status !== "ready") return null;
  return match;
}

export { AUTO_MODEL, AUTO_ID };
