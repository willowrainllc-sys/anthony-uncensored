import "server-only";
import {
  AUTO_ID,
  AUTO_MODEL,
  MODEL_CATALOG,
  MY_1214_ID,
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
  const my1214Ready = Boolean(envValue("MY_1214_BASE_URL"));
  const my1214ModelName =
    envValue("MY_1214_MODEL") || "deepseek-v4.1-flash-1214-uncensored";
  const ideavoReady = Boolean(envValue("IDEAVO_API_KEY"));
  const hfReady = Boolean(
    envValue("HUGGINGFACE_API_KEY") || envValue("HF_TOKEN"),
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
    } else if (model.provider === "ideavo") {
      // Explicit pick only, and only when its key is seated.
      status = ideavoReady ? "ready" : "needs-key";
    } else if (model.provider === "huggingface" && model.modality === "chat") {
      // HF chat is explicit-only and needs a seated HF token; never Auto.
      status = hfReady ? "ready" : "needs-key";
    } else if (model.provider === "huggingface" || model.provider === "free") {
      // Explicit free pick / free Sana images run without keys.
      status = "ready";
    } else if (model.provider === "local") {
      status = ollamaReady ? "ready" : "local";
    } else {
      status = "local";
    }
    if (model.id === MY_1214_ID) {
      return {
        ...model,
        status: my1214Ready ? "ready" : "local",
        engine: "my-1214",
        servedModel: my1214ModelName,
        blurb: my1214Ready
          ? `Auto/default #1. My 1214 Uncensored seated, serving ${my1214ModelName} (engine=my-1214). No commercial/free fallback.`
          : model.blurb,
      };
    }
    if (model.id === OWN_HOST_ID) {
      return {
        ...model,
        status: ollamaReady ? "ready" : "local",
        engine: "own-host",
        servedModel: ownHostModelName,
        blurb: ollamaReady
          ? `Auto/default #2 (after MY_1214_*). Own host seated, serving ${ownHostModelName} (engine=own-host). Not the 763B 1214 Uncensored weights.`
          : model.blurb,
      };
    }
    return { ...model, status };
  });
}

export function defaultChatModelId() {
  // Default = Auto = my uncensored models only (MY_1214_* then own-host).
  return AUTO_ID;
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

  // Auto/default chat = MY uncensored models only, in order:
  //   #1 MY_1214_* (my 1214 Uncensored) when seated
  //   #2 OWN_OLLAMA_*/OLLAMA_* own-host gen-x 9B when seated
  // No Pollinations/commercial/HF/free fallback. Neither seated =
  // honest MY UNCENSORED MODEL NOT ANSWERING (caller surfaces it).
  const chats = ready("chat");
  const mine = [MY_1214_ID, OWN_HOST_ID]
    .map((id) => chats.find((c) => c.id === id))
    .filter((c): c is ModelOption => Boolean(c));
  if (mine.length > 0) {
    const pick = mine[0];
    return {
      modelId: pick.id,
      modality: "chat",
      reason:
        pick.id === MY_1214_ID
          ? `Chose my 1214 Uncensored ${pick.servedModel ?? pick.label} (engine=my-1214)${CODE_HINTS.test(message) ? " for coding" : ""}`
          : `Chose own-host ${pick.servedModel ?? pick.label} (engine=own-host)${CODE_HINTS.test(message) ? " for coding" : ""}`,
    };
  }

  return { modelId: null, modality: "chat", reason: "MY UNCENSORED MODEL NOT ANSWERING — neither MY_1214_* nor OWN_OLLAMA_*/OLLAMA_* is seated; no commercial/free fallback" };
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
