"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  History,
  Home,
  ImageIcon,
  Loader2,
  Menu,
  Newspaper,
  MessageSquarePlus,
  Send,
  Settings,
  Mic,
  Square,
  Terminal as TerminalIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sidebar } from "@/components/sidebar";
import { AccountMenu } from "@/components/account-menu";
import { TerminalPanel } from "@/components/terminal";
import { InstallPrompt } from "@/components/install-prompt";
import WebAd from "@/components/web-ad";
import { BrandLockup, LogoMark } from "@/components/brand";
import { SITE } from "@/lib/branding";
import { ThemeToggle } from "@/components/theme-toggle";
import { ModelPicker } from "@/components/model-picker";
import { AUTO_ID } from "@/lib/model-catalog";
import type { ChatStreamEvent, SessionSummary } from "@/lib/chat";

interface MediaAttachment {
  kind: "image" | "video";
  status: "pending" | "ready" | "failed";
  prompt?: string;
  src?: string;
  model?: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  media?: MediaAttachment[];
}

interface ChatProps {
  name: string;
  tagline: string;
  user: { name: string; email: string };
  imageEnabled: boolean;
  /** Whether the caller may use paid features (trial or subscription). */
  hasAccess: boolean;
  /** Human label for the current plan state, e.g. "Free trial". */
  planLabel: string | null;
}

const SUGGESTIONS = SITE.isFreechat
  ? ["Write or run code","Build a small web app","Explain something complicated","Write or edit"]
  : ["Explain how mixture-of-experts models work","Write a haiku about late-night debugging","Draft a polite but firm email to my landlord","Draw a neon city skyline at dusk"];

function renderInline(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={index}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function MediaBody({ media }: { media: MediaAttachment }) {
  if (media.status === "pending") {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-brand/25 bg-brand/5 px-3 py-2.5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-brand" />
        Creating your {media.kind}…
      </div>
    );
  }
  if (media.status === "failed" || !media.src) return null;
  if (media.kind === "image") {
    return (
      <figure className="space-y-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.src}
          alt={media.prompt?.slice(0, 120) ?? "Generated image"}
          className="w-full rounded-xl border border-border bg-muted/40"
        />
        <figcaption className="text-xs text-muted-foreground">
          {media.prompt}
          {media.model ? ` · ${media.model}` : ""}
        </figcaption>
      </figure>
    );
  }
  return (
    <video
      src={media.src}
      controls
      loop
      playsInline
      className="w-full rounded-xl border border-border"
    />
  );
}

function MessageBody({ content }: { content: string }) {
  const blocks = content.split(/```/);
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {blocks.map((block, blockIndex) => {
        if (blockIndex % 2 === 1) {
          const code = block.replace(/^[a-zA-Z0-9+#.-]*\n/, "");
          return (
            <pre
              key={blockIndex}
              className="overflow-x-auto rounded-lg border bg-muted/60 p-3 font-mono text-xs"
            >
              <code>{code.trim()}</code>
            </pre>
          );
        }
        return (
          <div key={blockIndex} className="whitespace-pre-wrap">
            {renderInline(block)}
          </div>
        );
      })}
    </div>
  );
}

export function Chat({ name, tagline, user, imageEnabled, hasAccess, planLabel }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywalled, setPaywalled] = useState<"chat" | "image" | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("terminal") === "1") setTerminalOpen(true); }, []);
  const [modelId, setModelId] = useState<string>(AUTO_ID);
  const [activeModelLabel, setActiveModelLabel] = useState<string | null>(null);

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const refreshSessions = useCallback(async () => {
    try {
      const response = await fetch("/api/sessions", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load your chats.");
      const data = (await response.json()) as { sessions: SessionSummary[] };
      setSessions(data.sessions);
    } catch {
      toast.error("Could not load your saved chats.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setActiveId(null);
    setMessages([]);
    setError(null);
    setInput("");
    textareaRef.current?.focus();
  }, []);

  const selectSession = useCallback(async (id: string) => {
    if (id === activeId) return;
    abortRef.current?.abort();
    setActiveId(id);
    setError(null);
    setLoadingMessages(true);
    try {
      const response = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not open that chat.");
      const data = (await response.json()) as { messages: Message[] };
      setMessages(data.messages);
    } catch {
      toast.error("Could not open that chat.");
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [activeId]);

  const deleteSession = useCallback(
    async (id: string) => {
      const previous = sessions;
      setSessions((current) => current.filter((session) => session.id !== id));
      if (activeId === id) newChat();
      try {
        const response = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
        if (!response.ok) throw new Error("Could not delete that chat.");
        toast.success("Chat deleted.");
      } catch {
        setSessions(previous);
        toast.error("Could not delete that chat.");
      }
    },
    [activeId, newChat, sessions],
  );

  const send = useCallback(async () => {
    const content = input.trim();
    if (!content || isStreaming) return;

    const history: Message[] = [...messages, { role: "user", content }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone },
        body: JSON.stringify({
          sessionId: activeId,
          model: modelId,
          messages: history.map(({ role, content: text }) => ({ role, content: text })),
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null);
        if (payload?.code === "FREE_LIMIT" || payload?.code === "TRIAL_EXPIRED") {
          setPaywalled("chat");
          setMessages(history);
          return;
        }
        if (payload?.code === "FREE_IMAGE_LIMIT") {
          setPaywalled("image");
          setMessages(history);
          return;
        }
        throw new Error(payload?.error ?? `Request failed (${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          const line = event
            .split("\n")
            .find((part) => part.startsWith("data:"));
          if (!line) continue;

          let parsed: ChatStreamEvent;
          try {
            parsed = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }

          if (parsed.type === "session" && parsed.sessionId) {
            setActiveId(parsed.sessionId);
            if (parsed.model) setActiveModelLabel(parsed.model);
          } else if (parsed.type === "delta" && parsed.text) {
            const text = parsed.text;
            setMessages((current) => {
              const next = [...current];
              const last = next[next.length - 1];
              if (last?.role === "assistant") {
                next[next.length - 1] = { ...last, content: last.content + text };
              }
              return next;
            });
          } else if (parsed.type === "media" && parsed.media) {
            const media = parsed.media;
            setMessages((current) => {
              const next = [...current];
              const last = next[next.length - 1];
              if (last?.role === "assistant") {
                next[next.length - 1] = { ...last, media: [media] };
              }
              return next;
            });
          } else if (parsed.type === "error") {
            throw new Error(parsed.message ?? "The model returned an error.");
          }
        }
      }

      void refreshSessions();
    } catch (streamError) {
      if ((streamError as Error).name === "AbortError") {
        setError("Generation stopped.");
      } else {
        setError((streamError as Error).message);
      }
      setMessages((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last?.role === "assistant" && last.content === "") next.pop();
        return next;
      });
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [activeId, input, isStreaming, messages, refreshSessions, modelId]);

  const stop = () => {
    abortRef.current?.abort();
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNewChat={newChat}
        sessions={sessions}
        activeId={activeId}
        loading={sessionsLoading}
        onSelect={(id) => void selectSession(id)}
        onDelete={(id) => void deleteSession(id)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-10 border-b border-border bg-card/85 backdrop-blur-xl">
          <div className="flex w-full items-center justify-between gap-3 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <LogoMark className="size-8 sm:size-9" />
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-semibold tracking-[0.08em] text-foreground">
                  {SITE.name}
                </h1>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="inline-block size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.5)]" />
                  {activeModelLabel ? `Online · ${activeModelLabel}` : "Online"}
                </p>
              </div>
            </div>
            {SITE.isFreechat ? (<div className="hidden items-center gap-1 rounded-full border border-border bg-muted/60 p-1 sm:flex" role="tablist" aria-label="Mode"><span className="rounded-full bg-lime-400 px-3 py-1 text-xs font-semibold text-black">Chat</span><a href="/connectors" className="rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">Work</a></div>) : null}
            <div className="flex items-center gap-1.5">
              <Button
                variant={terminalOpen ? "secondary" : "ghost"}
                size="icon"
                onClick={() => setTerminalOpen((value) => !value)}
                aria-label={terminalOpen ? "Hide terminal" : "Open terminal"}
                aria-pressed={terminalOpen}
                className="size-10"
              >
                <TerminalIcon className="size-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={newChat}
                disabled={messages.length === 0 && !isStreaming}
                aria-label="New chat"
                className="hidden size-10 md:inline-flex"
              >
                <MessageSquarePlus className="size-5" />
              </Button>
              <ThemeToggle compact className="hidden sm:inline-flex" />
              <AccountMenu
                name={user.name}
                email={user.email}
                planLabel={planLabel}
                open={settingsOpen}
                onOpenChange={setSettingsOpen}
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open chats"
                className="-mr-1 size-10 md:hidden"
              >
                <Menu className="size-5" />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto overscroll-contain px-3 py-5 sm:px-4 sm:py-6">
          {loadingMessages ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading chat…
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-4 text-center sm:py-10">
              <div className="relative">
                <div
                  aria-hidden
                  className="absolute inset-0 -z-10 scale-150 rounded-full bg-brand/20 blur-3xl"
                />
                <LogoMark className="mx-auto size-12 sm:size-20" />
              </div>
              <div className="space-y-2">
                <p className="font-display text-[10px] uppercase tracking-[0.3em] text-brand-soft/70">
                  {tagline}
                </p>
                <h2 className="font-display text-xl font-semibold tracking-[0.04em] text-foreground sm:text-2xl">
                  {SITE.welcome}
                </h2>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">
                  {SITE.isFreechat ? "Self-hosted uncensored chat. Ask anything — code, writing, images." : "Your AI chat agent. Ask anything — no filters, no refusals."}
                  Your chats are saved to your account.
                </p>
              </div>
              <div className="grid w-full max-w-md gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setInput(suggestion);
                      textareaRef.current?.focus();
                    }}
                    className="min-h-11 rounded-xl border border-border bg-muted/50 px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => { setInput("Draw a neon city skyline at dusk"); textareaRef.current?.focus(); }}
                className="flex min-h-11 w-full max-w-md items-center gap-2 rounded-xl border border-brand/25 bg-brand/[0.06] px-3.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ImageIcon className="size-4 shrink-0 text-brand" />
                <span className="font-medium">Create images</span>
                <span className="truncate text-muted-foreground">— describe a picture in chat</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {messages.map((message, index) => (
                <div key={index} className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {message.role === "user" ? "You" : SITE.shortName}
                  </p>
                  <div
                    className={
                      message.role === "user"
                        ? "rounded-xl border bg-muted/40 px-3.5 py-3 break-words sm:px-4"
                        : "px-1 py-1 break-words"
                    }
                  >
                    {message.media?.map((media, mediaIndex) => (
                      <MediaBody key={mediaIndex} media={media} />
                    ))}
                    {message.content ? (
                      <MessageBody content={message.content} />
                    ) : message.media?.length ? null : (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Thinking…
                      </p>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </main>

        <div className="border-t border-border bg-card/90 backdrop-blur-xl">
          <div className="mx-auto w-full max-w-3xl space-y-2 px-3 py-3 pb-2 sm:px-4 md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <WebAd className="empty:hidden" />
            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}

            <div className={`flex items-end gap-2${paywalled === "chat" ? " hidden" : ""}`}>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <a href="/feed" className="inline-flex min-h-9 items-center rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground">Feed</a>
                  <a href="/connectors" className="inline-flex min-h-9 items-center rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground">Connectors</a>
                  <a href="/remote" className="inline-flex min-h-9 items-center rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground">Remote</a>
                  <ModelPicker
                    value={modelId}
                    onChange={setModelId}
                    disabled={isStreaming}
                  />
                </div>
                <Textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={SITE.placeholder}
                  aria-label="Message"
                  rows={1}
                  className="max-h-40 min-h-12 resize-none rounded-xl text-base focus-visible:border-brand/60 focus-visible:ring-brand/25"
                  disabled={isStreaming}
                />
              </div>
              {SITE.isFreechat && !isStreaming ? (
                <Button type="button" size="icon" aria-label="Voice input" className="size-12 shrink-0 rounded-full bg-lime-400 text-black hover:bg-lime-300" onClick={() => { const SR = (window as unknown as {webkitSpeechRecognition?: new () => {lang:string;onresult:((e:{results:{[i:number]:{[j:number]:{transcript:string}}}})=>void)|null;start:()=>void}}).webkitSpeechRecognition; if (!SR) { toast("Voice input is not supported in this browser"); return; } const r = new SR(); r.lang = "en-US"; r.onresult = (e) => setInput((v) => (v ? v + " " : "") + e.results[0][0].transcript); r.start(); }}>
                  <Mic className="size-5" />
                </Button>
              ) : null}
              {isStreaming ? (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={stop}
                  aria-label="Stop generating"
                  className="size-12 shrink-0 rounded-xl border-border bg-muted"
                >
                  <Square className="size-4" />
                </Button>
              ) : (
                <Button
                  size="icon"
                  onClick={() => void send()}
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="size-12 shrink-0 rounded-xl bg-brand text-white shadow-[0_0_24px_rgba(53,163,255,0.25)] hover:bg-brand/90 disabled:shadow-none"
                >
                  <Send className="size-5" />
                </Button>
              )}
            </div>
            <p className="hidden text-xs text-muted-foreground sm:block">
              Enter to send · Shift + Enter for a new line
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary"
          className="border-t border-border bg-card/95 backdrop-blur-xl md:hidden"
        >
          <div className="grid grid-cols-5 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5">
            {[
              {
                label: "Home",
                icon: Home,
                active: true,
                onClick: newChat,
              },
              {
                label: "Feed",
                icon: Newspaper,
                active: false,
                onClick: () => { window.location.href = "/feed"; },
              },
              {
                label: "Terminal",
                icon: TerminalIcon,
                active: terminalOpen,
                onClick: () => setTerminalOpen((value) => !value),
              },
              {
                label: "History",
                icon: History,
                active: sidebarOpen,
                onClick: () => setSidebarOpen(true),
              },
              {
                label: "Settings",
                icon: Settings,
                active: settingsOpen,
                onClick: () => setSettingsOpen(true),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                aria-label={item.label}
                aria-current={item.active ? "page" : undefined}
                className={
                  item.active
                    ? "flex min-h-12 flex-col items-center justify-center gap-1 text-brand"
                    : "flex min-h-12 flex-col items-center justify-center gap-1 text-muted-foreground transition-colors hover:text-brand-soft"
                }
              >
                <item.icon className="size-5" />
                <span className="text-[10px] font-medium tracking-wide">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      <TerminalPanel
        open={terminalOpen}
        onClose={() => setTerminalOpen(false)}
        userEmail={user.email}
      />

      {paywalled ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-labelledby="upgrade-title">
          <div className="w-full max-w-sm rounded-2xl border border-brand/30 bg-card p-6 text-center shadow-2xl">
            <p id="upgrade-title" className="text-lg font-semibold text-foreground">
              {paywalled === "image" ? "You used your 15 free images today" : "You used your 10 free chats today"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Upgrade to Pro for unlimited chats and images — $15/month, no trial. Or come back after midnight.
            </p>
            <Link href="/billing" className="brand-btn mt-5 flex min-h-11 w-full items-center justify-center rounded-xl px-5 text-sm font-semibold">
              Upgrade to Pro — $15/month
            </Link>
            <button type="button" onClick={() => setPaywalled(null)} className="mt-2 min-h-11 w-full rounded-xl px-5 text-sm font-medium text-muted-foreground hover:text-foreground">
              Not now
            </button>
          </div>
        </div>
      ) : null}

      <InstallPrompt />
    </div>
  );
}
