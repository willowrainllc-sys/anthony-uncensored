import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getBillingStatus } from "@/lib/billing";
import { getChatStore } from "@/lib/chat-store";
import {
  isChatMessage,
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGES,
  titleFromMessage,
  type ChatMessage,
  type ChatStreamEvent,
} from "@/lib/chat";
import { getSystemConfig } from "@/lib/system";
import { detectMediaIntent, extractPrompt } from "@/lib/media-intent";
import { generateImage, getHfToken } from "@/lib/media";
import { persistMedia } from "@/lib/storage";
import {
  AUTO_ID,
  type ModelOption,
} from "@/lib/model-catalog";
import {
  resolveModelOptions,
  routeAutoMessage,
  resolveRequestedModel,
} from "@/lib/model-router";
import { resolveChatTarget, ModelUnavailableError } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sse(event: ChatStreamEvent) {
  return `data: ${JSON.stringify(event)}\n\n`;
}

function streamMedia({
  kind,
  prompt,
  sessionId,
  hasToken,
  imageModel,
  append,
}: {
  kind: "image" | "video";
  prompt: string;
  sessionId: string;
  hasToken: boolean;
  imageModel?: string;
  append: (message: ChatMessage) => Promise<void>;
}) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) =>
        controller.enqueue(encoder.encode(sse(event)));

      send({ type: "session", sessionId });
      send({
        type: "media",
        media: { kind, status: "pending", prompt },
      });

      if (kind === "video") {
        send({
          type: "delta",
          text: "Video models (Wan 2.2, HunyuanVideo, LTX) are open source but run locally — Hugging Face's hosted inference doesn't serve text-to-video. Run one in ComfyUI and I can call it, or switch to an image model for a still.",
        });
        send({ type: "media", media: { kind, status: "failed", prompt } });
        send({ type: "done" });
        controller.close();
        return;
      }

      try {
        const image = await generateImage(prompt, 1024, imageModel);
        const stored = await persistMedia(image.dataUrl, "images").catch(() => ({
          src: image.dataUrl,
          stored: false,
        }));
        await append({
          role: "assistant",
          content: `![${prompt.slice(0, 80)}](${stored.stored ? stored.src : "generated image"})`,
        }).catch(() => {});
        send({
          type: "media",
          media: {
            kind,
            status: "ready",
            prompt,
            src: stored.src,
            model: image.model,
          },
        });
        send({
          type: "delta",
          text: `Here's your image, generated with ${image.model}.`,
        });
      } catch (error) {
        send({
          type: "delta",
          text: `I couldn't generate that image. ${(error as Error).message}`,
        });
        send({ type: "media", media: { kind, status: "failed", prompt } });
      }

      send({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}


/** Reads at most 240 chars of an upstream error body for diagnostics. Never
 * contains credentials — provider error strings only. */
async function upstreamDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.replace(/\s+/g, " ").slice(0, 240);
  } catch {
    return "";
  }
}

const FREE_MODELS = [
  "openai-fast",
  "openai",
  "mistral",
  "llama",
  "gemini",
  "deepseek",
];

async function fetchKeylessAnswer(messages: ChatMessage[]): Promise<string> {
  const response = await fetch(
    "https://keylessai.thryx.workers.dev/v1/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: getSystemConfig().prompt },
          ...messages.slice(-12),
        ],
      }),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new Error(`keyless:${response.status}`);
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("keyless:empty");
  return text;
}

async function fetchFreeAnswer(messages: ChatMessage[]): Promise<string> {
  try {
    return await fetchKeylessAnswer(messages);
  } catch {
    // Fall through to Pollinations aliases below.
  }
  const transcript = messages
    .slice(-12)
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n")
    .slice(-6000);
  const system = getSystemConfig().prompt.slice(0, 1000);
  const errors: string[] = [];

  // The public free tier intermittently rejects a single model alias (400) and
  // shares a low per-IP limit across all models (402). Try aliases in turn so a
  // broken alias still answers; a rate limit stops early since it is shared.
  for (const model of FREE_MODELS) {
    const url =
      "https://text.pollinations.ai/" +
      encodeURIComponent(transcript) +
      "?model=" +
      encodeURIComponent(model) +
      "&system=" +
      encodeURIComponent(system);
    let response: Response;
    try {
      response = await fetch(url, { cache: "no-store" });
    } catch {
      errors.push(`${model}:network`);
      continue;
    }
    if (response.ok) {
      const text = (await response.text()).trim();
      if (text) return text;
      errors.push(`${model}:empty`);
      continue;
    }
    const detail = await upstreamDetail(response);
    errors.push(`${model}:${response.status}`);
    if (response.status === 402 || response.status === 429) {
      throw new Error(`Free tier is rate limited. ${detail}`.slice(0, 240));
    }
  }

  throw new Error(
    `Free models unavailable (${errors.join(", ")}).`.slice(0, 240),
  );
}

function streamTextAnswer(
  answer: string,
  sessionId: string,
  model: string,
  append: (message: ChatMessage) => Promise<void>,
) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(
        encoder.encode(sse({ type: "session", sessionId, model })),
      );
      controller.enqueue(encoder.encode(sse({ type: "delta", text: answer })));
      await append({ role: "assistant", content: answer }).catch(() => {});
      controller.enqueue(encoder.encode(sse({ type: "done" })));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in to chat." }, { status: 401 });
  }
  const access = await getBillingStatus(session);
  if (!access.hasAccess) {
    return Response.json(
      {
        error:
          "Your free trial has ended. Subscribe to keep chatting, coding and creating images.",
        code: "TRIAL_EXPIRED",
      },
      { status: 402 },
    );
  }
  const store = getChatStore(session);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  const rawSessionId = (body as { sessionId?: unknown }).sessionId;
  const rawModel = (body as { model?: unknown }).model;
  const requestedModel = typeof rawModel === "string" ? rawModel : undefined;

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return Response.json({ error: "Send at least one message." }, { status: 400 });
  }
  if (rawMessages.length > MAX_MESSAGES) {
    return Response.json(
      { error: `Conversation is too long (max ${MAX_MESSAGES} messages).` },
      { status: 400 },
    );
  }
  if (!rawMessages.every(isChatMessage)) {
    return Response.json(
      { error: "Each message needs a role and string content." },
      { status: 400 },
    );
  }

  const messages: ChatMessage[] = rawMessages.map((message) => ({
    role: message.role,
    content: message.content.slice(0, MAX_MESSAGE_LENGTH),
  }));

  const lastUserMessage = [...messages].reverse().find((m) => m.role === "user");
  if (!lastUserMessage || !lastUserMessage.content.trim()) {
    return Response.json(
      { error: "Your message is empty. Type something to send." },
      { status: 400 },
    );
  }

  let sessionId =
    typeof rawSessionId === "string" && rawSessionId.length > 0
      ? rawSessionId
      : null;

  if (sessionId) {
    const existing = await store.load(sessionId);
    if (!existing) sessionId = null;
  }

  if (!sessionId) {
    const created = await store.create(
      titleFromMessage(lastUserMessage.content),
    );
    sessionId = created.id;
  }

  await store.append(sessionId, {
    role: "user",
    content: lastUserMessage.content,
  });

  const persistedSessionId = sessionId;

  // Resolve which model to run. Auto inspects the message; an explicit pick must
  // be ready, otherwise we fall back to the default chat model.
  const options = resolveModelOptions();
  const auto = requestedModel === AUTO_ID || !requestedModel;
  const decision = auto
    ? routeAutoMessage(lastUserMessage.content, options)
    : null;
  const chosen =
    resolveRequestedModel(requestedModel, options) ??
    (decision?.modelId
      ? options.find((o) => o.id === decision.modelId) ?? null
      : null);

  const mediaKind: "image" | "video" | null =
    decision?.modality === "image" || decision?.modality === "video"
      ? decision.modality
      : chosen?.modality === "image" || chosen?.modality === "video"
        ? chosen.modality
        : detectMediaIntent(lastUserMessage.content);

  if (mediaKind) {
    const chosenImage =
      chosen?.modality === "image"
        ? chosen.id
        : options.find((o) => o.modality === "image" && o.status === "ready")?.id;
    return streamMedia({
      kind: mediaKind,
      prompt: extractPrompt(lastUserMessage.content),
      sessionId: persistedSessionId,
      hasToken: Boolean(getHfToken()),
      imageModel: chosenImage,
      append: (message) => store.append(persistedSessionId, message),
    });
  }

  const chatModel: ModelOption | null =
    chosen && chosen.modality === "chat"
      ? chosen
      : options.find((o) => o.modality === "chat" && o.status === "ready") ?? null;

  if (!chatModel) {
    return Response.json(
      { error: "No chat model is configured.", code: "LLM_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  if (chatModel.provider === "free") {
    try {
      const answer = await fetchFreeAnswer(messages);
      return streamTextAnswer(
        answer,
        persistedSessionId,
        chatModel.label,
        (message) => store.append(persistedSessionId, message),
      );
    } catch (error) {
      return Response.json(
        {
          error: "Could not reach the free model provider. Try again.",
          code: "FREE_UPSTREAM_ERROR",
          upstream: { detail: (error as Error).message.slice(0, 240) },
        },
        { status: 502 },
      );
    }
  }

  let target;
  try {
    target = resolveChatTarget(chatModel);
  } catch (error) {
    const e = error as ModelUnavailableError;
    try {
      const answer = await fetchFreeAnswer(messages);
      return streamTextAnswer(
        answer,
        persistedSessionId,
        "Free public chat",
        (message) => store.append(persistedSessionId, message),
      );
    } catch (error) {
      return Response.json(
        {
          error: e.message,
          code: e.code ?? "MODEL_UNAVAILABLE",
          upstream: { detail: (error as Error).message.slice(0, 240) },
        },
        { status: 503 },
      );
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${target.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${target.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: target.model,
        stream: true,
        temperature: 0.7,
        messages: [
          { role: "system", content: getSystemConfig().prompt },
          ...messages,
        ],
      }),
      cache: "no-store",
    });
  } catch (error) {
    return Response.json(
      {
        error: "Could not reach the model provider. Try again.",
        code: "UPSTREAM_UNREACHABLE",
        upstream: {
          detail: (error as Error).message.slice(0, 240),
        },
      },
      { status: 502 },
    );
  }

  if (!upstream.ok || !upstream.body) {
    const upstreamStatus = upstream.status;
    const detail = upstream.ok ? "empty body" : await upstreamDetail(upstream);
    try {
      const answer = await fetchFreeAnswer(messages);
      return streamTextAnswer(
        answer,
        persistedSessionId,
        "Free public chat",
        (message) => store.append(persistedSessionId, message),
      );
    } catch (error) {
      return Response.json(
        {
          error: "Could not reach the model provider. Try again.",
          code: "UPSTREAM_ERROR",
          upstream: {
            status: upstreamStatus,
            detail: detail.slice(0, 240),
            freeError: (error as Error).message.slice(0, 240),
          },
        },
        { status: 502 },
      );
    }
  }

  const encoder = new TextEncoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(
        encoder.encode(
          sse({
            type: "session",
            sessionId: persistedSessionId,
            model: chatModel.label,
          }),
        ),
      );
      let buffer = "";
      let answer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += new TextDecoder().decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;

            let parsed: {
              choices?: { delta?: { content?: string } }[];
              error?: { message?: string };
            };
            try {
              parsed = JSON.parse(payload);
            } catch {
              continue;
            }

            if (parsed.error?.message) {
              controller.enqueue(
                encoder.encode(
                  sse({ type: "error", message: parsed.error.message }),
                ),
              );
              controller.close();
              return;
            }

            const text = parsed.choices?.[0]?.delta?.content;
            if (text) {
              answer += text;
              controller.enqueue(encoder.encode(sse({ type: "delta", text })));
            }
          }
        }
      } catch {
        controller.enqueue(
          encoder.encode(
            sse({ type: "error", message: "The response stream was interrupted." }),
          ),
        );
      }

      if (answer.trim()) {
        await store
          .append(persistedSessionId, { role: "assistant", content: answer })
          .catch(() => {});
      }

      controller.enqueue(encoder.encode(sse({ type: "done" })));
      controller.close();
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
