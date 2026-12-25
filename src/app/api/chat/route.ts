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
  MY_1214_ID,
  OWN_HOST_ID,
  type ModelOption,
} from "@/lib/model-catalog";
import {
  resolveModelOptions,
  routeAutoMessage,
  resolveRequestedModel,
} from "@/lib/model-router";
import {
  resolveChatTarget,
  autoModelStatus,
  MY_UNCENSORED_NOT_ANSWERING,
  ModelUnavailableError,
  type ChatTarget,
} from "@/lib/llm";
import { executeTool, routeToolIntent } from "@/lib/connector-tools";
import { selectedProviderTarget } from "@/lib/provider-server";
import { callMcpTool, listMcpTools } from "@/lib/mcp-server";
import { createApproval } from "@/lib/notifications-server";
import { saveAgentTask, listAgentTasks } from "@/lib/agent-tasks";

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

const FREE_PROVIDERS: { url: string; model: string }[] = [
  { url: "https://ai-gateway.kilo.ai/api/v1/chat/completions", model: "kilo-auto/free" },
  { url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", model: "DeepSeek-V4.1-Flash-1017" },
  { url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", model: "gpt-oss-120b" },
  { url: "https://api.llm7.io/v1/chat/completions", model: "gpt-oss:20b" },
  { url: "https://keylessai.thryx.workers.dev/v1/chat/completions", model: "gpt-4o-mini" },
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

async function fetchFreeAnswer(messages: ChatMessage[]): Promise<string> {
  const errors: string[] = [];
  for (const provider of FREE_PROVIDERS) {
    try {
      return await fetchOpenAiAnswer(provider.url, provider.model, messages);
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
  if (session && personaConfigured() && !(await ageVerified(session.user.email || undefined))) {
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

  // Natural browser intent: "open/browse/read https://…" runs the
  // built-in Playwright browser tool without /mcp syntax.
  const browseMatch = lastUserMessage.content.trim().match(
    /^(?:please\s+)?(?:open|browse|visit|read|fetch|go to)\s+(https?:\/\/\S+)\s*$/i,
  );
  if (browseMatch) {
    let text: string;
    try {
      const outcome = await callMcpTool("playwright", "browser_navigate", { url: browseMatch[1] }, false, { ownerKey: session.ownerKey });
      text = outcome.ok
        ? `**Browser** result:\n\n\`\`\`json\n${JSON.stringify(outcome.result, null, 2).slice(0, 6000)}\n\`\`\``
        : `**Browser** could not run: ${outcome.error}`;
    } catch (error) {
      text = `**Browser** could not run: ${(error as Error).message}`;
    }
    return withQuota(streamTextAnswer(
      text, persistedSessionId, "MCP · playwright",
      (message) => store.append(persistedSessionId, message),
    ));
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


  // TOOL-ROUTER-1 auto-agent execution before LLM: location/weather,
  // open browser/search/Playwright (executes MCP browser), connector-needed,
  // live feed. Never generic "I can't" when a tool/card can do it.
  {
    const t = lastUserMessage.content.trim();
    const reply = (text: string, label = "Tool router") =>
      withQuota(streamTextAnswer(text, persistedSessionId, label,
        (message) => store.append(persistedSessionId, message)));
    if (/\b(turn on|enable|use|share)?\s*(my\s+)?location\b|where am i|near me/i.test(t) && !/square locations/i.test(t)) {
      return reply("📍 **Location card** — tap **Allow** when your browser asks and I'll use your location for this. I can't switch your phone GPS on silently; the browser asks you first. Denied? Tell me a city and I'll run it from there.");
    }
    if (/weather|forecast|temperature outside|rain today/i.test(t)) {
      return reply("🌦️ **Weather card** — tap **Allow** for location and I'll pull your live weather, or tell me a city. (Weather engine: `/api/weather?lat=…&lon=…`, live.)");
    }
    const taskM = t.match(/^(?:create|save|add) (?:a )?task[: ]+(.+)$/i);
    if (taskM) {
      const saved = await saveAgentTask(session.ownerKey, taskM[1]);
      createApproval(session.ownerKey, {
        action: "task/run", target: `Task · ${taskM[1].slice(0, 120)}`,
        args: { title: taskM[1], taskId: saved.task.id },
        executor: { type: "agent-task", taskId: saved.task.id },
      });
      return reply(`✅ **Task saved:** ${taskM[1]} · status ${saved.task.status}${saved.durable ? "" : " (memory until database table seated)"}\n\nApproval card popped up — tap **Allow** and I'll work it and report back here, or **Deny** and nothing runs.`);
    }
    if (/^(my tasks|list tasks|show tasks|task list)\.?$/i.test(t)) {
      const listed = await listAgentTasks(session.ownerKey);
      return reply(listed.tasks.length
        ? `🗂️ **Your tasks** (${listed.store}):\n${listed.tasks.map((x) => `- ${x.title} · ${x.status}`).join("\n")}`
        : "🗂️ No tasks saved yet — say **create task: …** and I'll save it and pop the approval card.");
    }
    if (/connectors? (working|status|list)|what connectors/i.test(t)) {
      return reply("🔌 **Connectors** — open [Connectors](/connectors) to see connected vs available, tap Connect on one (Gmail, Calendar, Drive, GitHub…), then ask me to run it and I will. Writes always pop an approval card first.");
    }
    const urlIn = t.match(/https?:\/\/\S+/i)?.[0];
    const searchM = t.match(/^(?:please\s+)?(?:open your browser and\s+)?(?:search(?:\s+(?:google|the web|online))?(?:\s+for)?|google|look up)\s+(.+)$/i);
    if (/^open( your| the)? browser\.?$/i.test(t) || /^browser\.?$/i.test(t) ||
        /playwright|automation|automate|run a script|check (the )?sites/i.test(t) || searchM) {
      const target = urlIn || (searchM
        ? `https://www.google.com/search?q=${encodeURIComponent(searchM[1].trim())}`
        : /playwright|automation/i.test(t) ? "https://example.com" : "https://www.google.com");
      let text: string;
      try {
        const outcome = await callMcpTool("playwright", "browser_navigate", { url: target }, false, { ownerKey: session.ownerKey });
        text = outcome.ok
          ? `🌐 **Browser open** — I ran it: ${target}\n\n\`\`\`json\n${JSON.stringify(outcome.result, null, 2).slice(0, 4000)}\n\`\`\`\nTell me what to click/type next, or take the wheel.`
          : `🌐 **Browser card ready** — opening ${target} for you. Worker said: ${outcome.error}. Tap the browser card / take the wheel and we set it up together — not a dead end.`;
      } catch (error) {
        text = `🌐 **Browser card ready** — opening ${target} for you. Worker: ${(error as Error).message}. Take the wheel and we set it up together.`;
      }
      return reply(text, "Browser · playwright");
    }
    const CONN: [RegExp, string, string][] = [
      [/gmail|inbox|my email|newest emails/i, "gmail", "Gmail"],
      [/calendar|my schedule|events today/i, "google-calendar", "Google Calendar"],
      [/google drive|my drive|drive files/i, "google-drive", "Google Drive"],
      [/notion/i, "notion", "Notion"],
      [/github|my repos|pull requests/i, "github", "GitHub"],
      [/slack/i, "slack", "Slack"],
      [/stripe|my balance/i, "stripe", "Stripe"],
      [/vercel|deployments/i, "vercel", "Vercel"],
    ];
    const conn = CONN.find(([re]) => re.test(t));
    if (conn) {
      return reply(`🔌 I can do that — connect **${conn[2]}** first, one tap: [Connect ${conn[2]}](/connectors?connect=${conn[1]}), then say it again and I'll run it.`);
    }
    if (/live tv|tv feed|feed stories|what'?s on (the )?(live )?tv|newest stories|streaming/i.test(t)) {
      try {
        const j = await (await fetch("https://anthonyasi.com/api/feed", { cache: "no-store" })).json();
        const chans = (j.channels || []).map((c: { name: string }) => c.name).join(", ");
        const cards = (j.cards || []).slice(0, 5).map((c: { title: string; source: string }) => `- ${c.title} (${c.source})`).join("\n");
        return reply(`📺 **Live feed** — channels: ${chans}\n\n${cards}\n\nOpen the Feed tab to watch.`);
      } catch {
        return reply("📺 **Live feed card** — open the Feed tab; the rail is streaming there.");
      }
    }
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

  // Auto/default = MY uncensored models only, in order: MY_1214_* first
  // when seated, then OWN_OLLAMA_*/OLLAMA_* own-host gen-x 9B. No
  // Pollinations/commercial/HF/free fallback, ever. Explicit picks run
  // exactly that pick (HF explicit-only) with no fallback either.
  const myCandidates = [MY_1214_ID, OWN_HOST_ID]
    .map((id) => options.find((o) => o.id === id && o.status === "ready"))
    .filter((o): o is ModelOption => Boolean(o));
  const chatModel: ModelOption | null = auto
    ? (myCandidates[0] ?? null)
    : chosen && chosen.modality === "chat"
      ? chosen
      : null;

  if (!chatModel) {
    const autoStatus = autoModelStatus();
    return Response.json(
      {
        error: auto
          ? autoStatus.message
          : "That model is not seated/ready. Pick Auto (my uncensored models) or a ready explicit model — no fallback was used.",
        code: auto ? "MY_UNCENSORED_NOT_ANSWERING" : "MODEL_NOT_READY",
        autoStatus,
      },
      { status: 503 },
    );
  }

  const isMyModel =
    chatModel.id === MY_1214_ID || chatModel.id === OWN_HOST_ID;
  // Bring-your-own provider only for an explicit non-my pick; it never
  // pre-empts Auto/default or my models, and never acts as a fallback.
  const providerTarget =
    auto || isMyModel
      ? null
      : await selectedProviderTarget().catch(() => null);

  // Explicit free pick only: the free chain is never a fallback.
  if (!providerTarget && !auto && chatModel.provider === "free") {
    try {
      const answer = await fetchFreeAnswer(messages);
      return withQuota(streamTextAnswer(
        answer,
        persistedSessionId,
        chatModel.label,
        (message) => store.append(persistedSessionId, message),
      ));
    } catch (error) {
      return Response.json(
        {
          error: "Could not reach the explicitly picked free model provider. Try again.",
          code: "FREE_UPSTREAM_ERROR",
          upstream: { detail: (error as Error).message.slice(0, 240) },
        },
        { status: 502 },
      );
    }
  }

  // Candidates in order. Auto tries MY_1214, then own-host; an explicit
  // pick tries only itself. Failure of all = honest not-answering.
  const candidates: ModelOption[] = auto ? myCandidates : [chatModel];
  let target: (ChatTarget & { label?: string }) | null = providerTarget;
  let upstream: Response | null = null;
  let lastDetail = "";
  let lastStatus: number | undefined;
  const attempts: { modelId: string; engine?: string; detail: string }[] = [];

  const attempt = async (
    candidateTarget: ChatTarget & { label?: string },
  ): Promise<Response | null> => {
    try {
      const res = await fetch(
        `${candidateTarget.baseUrl.replace(/\/+$/, "")}/chat/completions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${candidateTarget.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: candidateTarget.model,
            stream: true,
            temperature: 0.7,
            messages: [
              { role: "system", content: getSystemConfig().prompt + "\n" + settingsPrompt(await readSettings()) },
              ...messages,
            ],
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(candidateTarget.timeoutMs ?? 60_000),
        },
      );
      if (!res.ok || !res.body) {
        lastStatus = res.status;
        lastDetail = res.ok ? "empty body" : await upstreamDetail(res);
        return null;
      }
      return res;
    } catch (error) {
      lastDetail = (error as Error).message.slice(0, 240);
      return null;
    }
  };

  if (providerTarget) {
    upstream = await attempt(providerTarget);
    if (!upstream) {
      attempts.push({ modelId: chatModel.id, detail: lastDetail });
    }
  } else {
    for (const candidate of candidates) {
      let candidateTarget: ChatTarget & { label?: string };
      try {
        candidateTarget = resolveChatTarget(candidate);
      } catch (error) {
        const e = error as ModelUnavailableError;
        attempts.push({ modelId: candidate.id, detail: e.message });
        lastDetail = e.message;
        continue;
      }
      upstream = await attempt(candidateTarget);
      if (upstream) {
        target = candidateTarget;
        break;
      }
      attempts.push({
        modelId: candidate.id,
        engine: candidateTarget.engine,
        detail: lastDetail,
      });
    }
  }

  if (!upstream || !target) {
    const autoStatus = autoModelStatus();
    return Response.json(
      {
        error:
          auto || isMyModel
            ? `${MY_UNCENSORED_NOT_ANSWERING} — ${auto ? "neither MY_1214_* nor own-host Ollama answered" : `${chatModel.label} did not answer`}. No commercial/free/HF fallback was used.`
            : "Could not reach the explicitly picked model provider. No fallback was used.",
        code:
          auto || isMyModel
            ? "MY_UNCENSORED_NOT_ANSWERING"
            : "UPSTREAM_ERROR",
        autoStatus,
        upstream: { status: lastStatus, detail: lastDetail.slice(0, 240), attempts },
      },
      { status: 503 },
    );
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
            model: providerTarget
              ? providerTarget.label
              : (target.label ?? chatModel.label),
            engine: target.engine,
            servedModel: target.model,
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