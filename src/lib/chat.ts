export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatStreamEvent {
  type: "delta" | "error" | "done" | "session" | "media" | "browser";
  text?: string;
  message?: string;
  sessionId?: string;
  /** Human label of the model that produced this reply. */
  model?: string;
  /** Engine that actually ran, e.g. "own-host". */
  engine?: string;
  /** Exact served model name on that engine. */
  servedModel?: string;
  browser?: {
    status: "loading" | "done" | "failed";
    url: string;
    task?: string;
    title?: string;
    excerpt?: string;
    links?: { text: string; href: string }[];
    steps?: string[];
    /** Engine that actually ran: obscura | remote-extension | builtin-browser. */
    via?: string;
    /** Rendered viewport (Obscura/Remote), data URL. */
    screenshot?: string;
  };
  media?: {
    kind: "image" | "video";
    status: "pending" | "ready" | "failed";
    prompt?: string;
    src?: string;
    model?: string;
  };
}

export interface SessionSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export const MAX_MESSAGES = 40;
export const MAX_MESSAGE_LENGTH = 8000;

export function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string"
  );
}

export function titleFromMessage(content: string) {
  const clean = content.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 60 ? `${clean.slice(0, 60)}…` : clean;
}
