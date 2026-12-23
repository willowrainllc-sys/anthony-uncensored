import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { personaConfigured, ageVerified } from "@/lib/persona";
import { getBillingStatus } from "@/lib/billing";
import { quotaCookieValue, readQuota } from "@/lib/free-quota";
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
import { readSettings, settingsPrompt } from "@/lib/user-settings";
import { detectMediaIntent, extractPrompt } from "@/lib/media-intent";
import { generateImage, generateVideo, getHfToken } from "@/lib/media";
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
import { executeTool, routeToolIntent } from "@/lib/connector-tools";
import { selectedProviderTarget } from "@/lib/provider-server";
import { callMcpTool, listMcpTools } from "@/lib/mcp-server";
import { createApproval } from "@/lib/notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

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
        try {
          const video = await generateVideo(prompt);
          const stored = video.animated
            ? await persistMedia(video.dataUrl, "images").catch(() => ({ src: video.dataUrl, stored: false }))
            : { src: video.dataUrl, stored: false };
          await append({ role: "assistant", content: `Generated video: ${prompt.slice(0, 120)} (${video.model})` }).catch(() => {});
          send({ type: "media", media: { kind, status: "ready", prompt, src: stored.src, model: video.model } });
          send({ type: "delta", text: video.animated
            ? `Here's your video — animated from a generated frame (${video.model}). Tap Download video to save it as a file.`
            : `Here's your video, generated with ${video.model}.` });
        } catch (error) {
          send({ type: "delta", text: `I couldn't generate that video. ${(error as Error).message}` });
          send({ type: "media", media: { kind, status: "failed", prompt } });
        }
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

// Honest fallback only when DeepSeek V4.1 Flash Uncensored (Auto #1) is
// unavailable: stock DeepSeek V4.1 Flash first, then other free providers.
// The answering model is disclosed in the session event, never relabeled.
const FREE_PROVIDERS: { url: string; model: string; label: string }[] = [
  { url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", model: "DeepSeek-V4.1-Flash-1017", label: "Fallback · OVH DeepSeek-V4.1-Flash-1017 (stock)" },
  { url: "https://ai-gateway.kilo.ai/api/v1/chat/completions", model: "kilo-auto/free", label: "Fallback · Kilo kilo-auto/free" },
  { url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", model: "gpt-oss-120b", label: "Fallback · gpt-oss-120b" },
  { url: "https://api.llm7.io/v1/chat/completions", model: "gpt-oss:20b", label: "Fallback · gpt-oss:20b" },
  { url: "https://keylessai.thryx.workers.dev/v1/chat/completions", model: "gpt-4o-mini", label: "Fallback · gpt-4o-mini" },
  { url: "https://text.pollinations.ai/openai", model: "openai-fast", label: "Fallback · openai-fast" },
];

async function fetchOpenAiAnswer(
  url: string,
  model: string,
  messages: ChatMessage[],
): Promise<string> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: getSystemConfig().prompt + "\n" + settingsPrompt(await readSettings()) },
        ...messages.slice(-12),
      ],
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${model}:${response.status}`);
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${model}:empty`);
  return text;
}

async function fetchFreeAnswer(messages: ChatMessage[]): Promise<{ answer: string; label: string }> {
  const errors: string[] = [];
  for (const provider of FREE_PROVIDERS) {
    try {
      return { answer: await fetchOpenAiAnswer(provider.url, provider.model, messages), label: provider.label };
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  throw new Error(`Free providers unavailable (${errors.join(", ")}).`.slice(0, 240));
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
  if (session && personaConfigured() && !(await ageVerified())) {
    return Response.json({ error: "Age verification required (18+).", code: "AGE_VERIFY_REQUIRED", verifyUrl: "/verify" }, { status: 403 });
  }
  if (!session) {
    return Response.json({ error: "Sign in to chat." }, { status: 401 });
  }
  const access = await getBillingStatus(session);
  const quota = readQuota(request.headers.get("cookie"), session.ownerKey, request.headers.get("x-timezone"));
  const subscribed = access.reason === "subscribed" || access.reason === "admin"; // admin = unlimited
  if (!subscribed && quota.remaining <= 0) {
    return Response.json(
      { error: "You used your 10 free chats today. Upgrade to Pro for unlimited chats, or come back after midnight.", code: "FREE_LIMIT", quota },
      { status: 402 },
    );
  }
  const withQuota = (res: Response, kind?: "image" | "video" | null) => {
    if (!subscribed) {
      const next = { ...quota, used: quota.used + 1, remaining: Math.max(0, quota.remaining - 1),
        imagesUsed: kind ? quota.imagesUsed + 1 : quota.imagesUsed,
        imagesRemaining: kind ? Math.max(0, quota.imagesRemaining - 1) : quota.imagesRemaining };
      res.headers.append("Set-Cookie", quotaCookieValue(next, session.ownerKey));
      res.headers.set("X-Free-Remaining", String(next.remaining));
      res.headers.set("X-Free-Images-Remaining", String(next.imagesRemaining));
    }
    return res;
  };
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

  // Agent browser task: any browse/check/search ask with a URL (or a
  // web-search ask) pops the browser up in chat and the agent handles
  // it — navigate, follow a named link, read the page, answer from it.
  const rawAsk = lastUserMessage.content.trim();
  const urlInAsk = rawAsk.match(/https?:\/\/[^\s)]+/i)?.[0]?.replace(/[.,!?]+$/, "");
  const searchAsk = rawAsk.match(/^(?:please\s+)?(?:search(?:\s+the\s+(?:web|internet))?(?:\s+for)?|look\s+up|google)\s+(.+)$/i);
  const browseVerb = /\b(open|browse|visit|read|fetch|check|look at|go to|summar|what does|what is on|tell me|find|show me)\b/i.test(rawAsk);
  const browseUrl = urlInAsk && (browseVerb || rawAsk === urlInAsk)
    ? urlInAsk
    : searchAsk
      ? `https://www.bing.com/search?q=${encodeURIComponent(searchAsk[1].trim())}`
      : null;
  if (browseUrl) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: ChatStreamEvent) => controller.enqueue(encoder.encode(sse(event)));
        send({ type: "session", sessionId: persistedSessionId, model: "Agent browser" });
        send({ type: "browser", browser: { status: "loading", url: browseUrl, task: rawAsk, steps: [`Opening ${browseUrl}`] } });
        let answer: string;
        try {
          const steps = [`Opened ${browseUrl}`];
          let outcome = await callMcpTool("playwright", "browser_navigate", { url: browseUrl }, false, { ownerKey: session.ownerKey });
          if (!outcome.ok) throw new Error(outcome.error ?? "Browser could not open that page.");
          let page = outcome.result as { title?: string; text?: string; url?: string; via?: string; screenshot?: string; links?: { text: string; href: string }[] };
          // Follow a link the user named ("click More information…").
          const clickAsk = rawAsk.match(/\b(?:click|follow|open)\s+(?:the\s+)?["“]([^"”]+)["”]/i)?.[1]
            ?? rawAsk.match(/\bclick\s+(?:the\s+)?([\w ]{3,40}?)(?:\s+link)?(?:\s+and\b|\s*$)/i)?.[1];
          if (clickAsk && page.links?.length) {
            const want = clickAsk.trim().toLowerCase(); const link = page.links.find((l) => l.text.trim().toLowerCase() === want) ?? page.links.find((l) => l.text.toLowerCase().includes(want));
            if (link) {
              steps.push(`Clicked "${link.text}"`);
              send({ type: "browser", browser: { status: "loading", url: link.href, task: rawAsk, steps } });
              // The user explicitly asked for this click in this message.
              outcome = await callMcpTool("playwright", "browser_click", { url: page.url ?? browseUrl, text: link.text }, true, { ownerKey: session.ownerKey });
              if (!outcome.ok) {
                outcome = await callMcpTool("playwright", "browser_navigate", { url: link.href }, false, { ownerKey: session.ownerKey });
              }
              if (outcome.ok) page = outcome.result as typeof page;
            }
          }
          const pageText = (page.text ?? "").slice(0, 6000);
          send({ type: "browser", browser: {
            status: "done", url: page.url ?? browseUrl, task: rawAsk,
            title: page.title ?? "", excerpt: pageText.slice(0, 600),
            links: (page.links ?? []).slice(0, 8).map((l) => ({ text: l.text, href: l.href })),
            steps, via: page.via, screenshot: page.screenshot,
          } });
          // Answer the actual ask from the page, not a raw JSON dump.
          try {
            answer = await fetchFreeAnswer([
              { role: "system", content: "You are an agent that just browsed a web page for the user. Answer their request using ONLY the page content provided. Be direct and concise. Never say you cannot browse — you just did. Cite the page title/URL." },
              { role: "user", content: `Request: ${rawAsk}\n\nPage: ${page.title ?? ""} (${page.url ?? browseUrl})\n\n${pageText}` },
            ]);
          } catch {
            answer = `**${page.title || "Page"}** — ${page.url ?? browseUrl}\n\n${pageText.slice(0, 1500)}`;
          }
        } catch (error) {
          send({ type: "browser", browser: { status: "failed", url: browseUrl, task: rawAsk, excerpt: (error as Error).message } });
          answer = `I opened the browser but couldn't finish that: ${(error as Error).message}`;
        }
        send({ type: "delta", text: answer });
        await store.append(persistedSessionId, { role: "assistant", content: answer }).catch(() => {});
        send({ type: "done" });
        controller.close();
      },
    });
    return withQuota(new Response(stream, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
    }));
  }

  // MCP agent tools: /mcp <server> <tool> {json} [approve], or
  // /mcp <server> tools to list. Write tools need the approve suffix.
  const mcpMatch = lastUserMessage.content.trim().match(/^\/mcp\s+(\S+)(?:\s+(\S+))?(?:\s+([\s\S]*))?$/i);
  if (mcpMatch) {
    const [, serverId, toolName, rest] = mcpMatch;
    let text: string;
    try {
      if (!toolName || toolName.toLowerCase() === "tools") {
        const tools = await listMcpTools(serverId, { ownerKey: session.ownerKey });
        text = `**MCP ${serverId}** — ${tools.length} agent tools:\n\n` +
          tools.map((t) => `- \`${t.name}\`${t.readOnly ? " (read-only)" : ""}${t.description ? ` — ${t.description.slice(0, 120)}` : ""}`).join("\n") +
          `\n\nRun one with \`/mcp ${serverId} <tool> {}\``;
      } else {
        // No "approve" word bypass: write tools always go through the
        // approval card (exact args shown, Allow/Deny tap). A pasted
        // message containing "approve" must not run writes.
        const approved = false;
        const jsonText = (rest ?? "").replace(/\bapprove\s*$/i, "").trim();
        let args: Record<string, unknown> = {};
        if (jsonText) {
          try { args = JSON.parse(jsonText) as Record<string, unknown>; }
          catch { throw new Error("Arguments must be JSON, e.g. /mcp context7 resolve-library-id {\"libraryName\":\"react\"}"); }
        }
        const outcome = await callMcpTool(serverId, toolName, args, approved, { ownerKey: session.ownerKey });
        if (outcome.needsApproval) {
          createApproval(session.ownerKey, {
            action: `${serverId}/${toolName}`,
            target: `MCP server ${serverId} · write action`,
            args,
            executor: { type: "mcp-tool", server: serverId, tool: toolName },
          });
        }
        text = outcome.needsApproval
          ? `Approval needed: **${serverId}/${toolName}** is a write action. An approval card just popped up — tap **Allow** to run exactly this, or **Deny** and nothing runs.\n\nArguments: \`${JSON.stringify(args)}\``
          : outcome.ok
            ? `**${serverId}/${toolName}** result:\n\n\`\`\`json\n${JSON.stringify(outcome.result, null, 2).slice(0, 6000)}\n\`\`\``
            : `**${serverId}/${toolName}** could not run: ${outcome.error}`;
      }
    } catch (error) {
      text = `**MCP ${serverId}** could not run: ${(error as Error).message}`;
    }
    return withQuota(streamTextAnswer(
      text, persistedSessionId, `MCP · ${serverId}`,
      (message) => store.append(persistedSessionId, message),
    ));
  }

  // Connector tools (Muse-style agent actions): a matched intent or an
  // explicit /tool command runs the connected connector's tool. Read
  // tools run now; write tools stop for explicit approval.
  const toolIntent = await routeToolIntent(lastUserMessage.content);
  if (toolIntent) {
    const approved = false; // approval card only — see /mcp note above
    const outcome = await executeTool(toolIntent.tool.id, toolIntent.args, { approved, allowEnvToken: access.reason === "admin", ownerKey: session.ownerKey });
    if (outcome.needsApproval) {
      createApproval(session.ownerKey, {
        action: toolIntent.tool.name || toolIntent.tool.id,
        target: `${toolIntent.tool.connectorId} · ${toolIntent.tool.id} · write action`,
        args: toolIntent.args,
        executor: { type: "connector-tool", tool: toolIntent.tool.id },
      });
    }
    const text = outcome.needsApproval
      ? `Approval needed: **${toolIntent.tool.id}** is a write action. An approval card just popped up — tap **Allow** to run exactly this, or **Deny** and nothing runs.\n\nArguments: \`${JSON.stringify(toolIntent.args)}\``
      : outcome.ok
        ? `**${toolIntent.tool.id}** result:\n\n\`\`\`json\n${JSON.stringify(outcome.result, null, 2).slice(0, 6000)}\n\`\`\``
        : `**${toolIntent.tool.id}** could not run: ${outcome.error}`;
    return withQuota(streamTextAnswer(
      text,
      persistedSessionId,
      `Connector tool · ${toolIntent.tool.connectorId}`,
      (message) => store.append(persistedSessionId, message),
    ));
  }

  // Previous media prompt (for "another one" / "make it blue" follow-ups).
  const prevMediaPrompt = (() => {
    for (let i = messages.length - 2; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "user" && detectMediaIntent(m.content)) return extractPrompt(m.content);
      if (m.role === "assistant" && /generated (image|video)|Here's your (image|video)/i.test(m.content)) continue;
    }
    return null;
  })();
  // A clear image/video ask always generates — even when a chat model
  // (e.g. DeepSeek) is explicitly picked. That was the Dec 22 bug: chat
  // answered "I can't generate images" instead of routing to Sana/FLUX.
  const intentKind = detectMediaIntent(lastUserMessage.content, prevMediaPrompt);
  const mediaKind: "image" | "video" | null =
    intentKind ??
    (chosen?.modality === "image" || chosen?.modality === "video"
      ? chosen.modality
      : decision?.modality === "image" || decision?.modality === "video"
        ? decision.modality
        : null);

  if (mediaKind) {
    if (!subscribed && quota.imagesRemaining <= 0) {
      return Response.json({ error: "You used your 5 free images today. Upgrade to Pro for unlimited, or come back after midnight.", code: "FREE_IMAGE_LIMIT", quota }, { status: 402 });
    }
    const chosenImage =
      chosen?.modality === "image"
        ? chosen.id
        : options.find((o) => o.modality === "image" && o.status === "ready")?.id;
    return withQuota(streamMedia({
      kind: mediaKind,
      prompt: extractPrompt(lastUserMessage.content, prevMediaPrompt),
      sessionId: persistedSessionId,
      hasToken: Boolean(getHfToken()),
      imageModel: chosenImage,
      append: (message) => store.append(persistedSessionId, message),
    }), mediaKind);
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

  // Bring-your-own provider (hamburger Provider panel): when the user has
  // selected one, chat routes through their key/model. Upstream failure
  // still falls back to the free chain below, honestly labelled.
  const providerTarget = await selectedProviderTarget().catch(() => null);

  if (!providerTarget && chatModel.provider === "free") {
    try {
      const { answer, label } = await fetchFreeAnswer(messages);
      return withQuota(streamTextAnswer(
        answer,
        persistedSessionId,
        label,
        (message) => store.append(persistedSessionId, message),
      ));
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
    target = providerTarget ?? resolveChatTarget(chatModel);
  } catch (error) {
    const e = error as ModelUnavailableError;
    try {
      const { answer, label } = await fetchFreeAnswer(messages);
      return withQuota(streamTextAnswer(
        answer,
        persistedSessionId,
        label,
        (message) => store.append(persistedSessionId, message),
      ));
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
          { role: "system", content: getSystemConfig().prompt + "\n" + settingsPrompt(await readSettings()) },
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
      const { answer, label } = await fetchFreeAnswer(messages);
      return withQuota(streamTextAnswer(
        answer,
        persistedSessionId,
        label,
        (message) => store.append(persistedSessionId, message),
      ));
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
            model: providerTarget ? providerTarget.label : chatModel.label,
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

  return withQuota(new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  }));
}