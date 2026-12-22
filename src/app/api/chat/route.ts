import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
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

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_URL = process.env.IDEAVO_BASE_URL ?? "https://pulse.ideavo.ai/v1";
const MODEL = process.env.IDEAVO_MODEL ?? "deepseek/deepseek-v4.1-flash-1017";
const API_KEY = process.env.IDEAVO_API_KEY;

function sse(event: ChatStreamEvent) {
  return `data: ${JSON.stringify(event)}\n\n`;
}

function streamMedia({
  kind,
  prompt,
  sessionId,
  hasToken,
  append,
}: {
  kind: "image" | "video";
  prompt: string;
  sessionId: string;
  hasToken: boolean;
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
          text: "Video generation isn't wired up yet — Hugging Face's hosted inference doesn't serve text-to-video models. I can generate an image now, or you can run Wan 2.1/2.2 or HunyuanVideo locally in ComfyUI.",
        });
        send({ type: "media", media: { kind, status: "failed", prompt } });
        send({ type: "done" });
        controller.close();
        return;
      }

      try {
        const image = await generateImage(prompt);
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


async function fetchFreeAnswer(messages: ChatMessage[]): Promise<string> {
  const transcript = messages
    .slice(-12)
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n")
    .slice(-6000);
  const url =
    "https://text.pollinations.ai/" +
    encodeURIComponent(transcript) +
    "?model=openai-fast&system=" +
    encodeURIComponent(getSystemConfig().prompt.slice(0, 1000));
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Free model returned ${response.status}`);
  const text = (await response.text()).trim();
  if (!text) throw new Error("Free model returned no text");
  return text;
}

function streamTextAnswer(
  answer: string,
  sessionId: string,
  append: (message: ChatMessage) => Promise<void>,
) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(sse({ type: "session", sessionId })));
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
  const store = getChatStore(session);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  const rawSessionId = (body as { sessionId?: unknown }).sessionId;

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

  const mediaIntent = detectMediaIntent(lastUserMessage.content);
  if (mediaIntent) {
    return streamMedia({
      kind: mediaIntent,
      prompt: extractPrompt(lastUserMessage.content),
      sessionId: persistedSessionId,
      hasToken: true,
      append: (message) => store.append(persistedSessionId, message),
    });
  }

  if (!API_KEY) {
    try {
      const answer = await fetchFreeAnswer(messages);
      return streamTextAnswer(answer, persistedSessionId, (message) =>
        store.append(persistedSessionId, message),
      );
    } catch {
      return Response.json(
        { error: "Could not reach the model provider. Try again." },
        { status: 502 },
      );
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        stream: true,
        temperature: 0.7,
        messages: [
          { role: "system", content: getSystemConfig().prompt },
          ...messages,
        ],
      }),
      cache: "no-store",
    });
  } catch {
    return Response.json(
      { error: "Could not reach the model provider. Try again." },
      { status: 502 },
    );
  }

  if (!upstream.ok || !upstream.body) {
    try {
      const answer = await fetchFreeAnswer(messages);
      return streamTextAnswer(answer, persistedSessionId, (message) =>
        store.append(persistedSessionId, message),
      );
    } catch {
      return Response.json(
        { error: "Could not reach the model provider. Try again." },
        { status: 502 },
      );
    }
  }

  const encoder = new TextEncoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(
        encoder.encode(sse({ type: "session", sessionId: persistedSessionId })),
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
