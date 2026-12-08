export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatStreamEvent {
  type: "delta" | "error" | "done";
  text?: string;
  message?: string;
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
