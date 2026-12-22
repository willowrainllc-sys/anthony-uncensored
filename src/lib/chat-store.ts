import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { chatMessages, chatSessions } from "./chat-schema";
import type { AppSession } from "./session";
import type { ChatMessage, SessionSummary } from "./chat";

export interface ChatStore {
  list(): Promise<SessionSummary[]>;
  create(title: string): Promise<SessionSummary>;
  load(id: string): Promise<{
    session: { id: string; title: string };
    messages: ChatMessage[];
  } | null>;
  remove(id: string): Promise<boolean>;
  append(id: string, message: ChatMessage): Promise<void>;
}

function toSummary(row: {
  id: string;
  title: string;
  updatedAt: Date | string;
}): SessionSummary {
  return {
    id: row.id,
    title: row.title,
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : new Date(row.updatedAt).toISOString(),
  };
}

function betterAuthStore(session: AppSession): ChatStore {
  const userId = session.user.id;
  return {
    async list() {
      const rows = await db
        .select({
          id: chatSessions.id,
          title: chatSessions.title,
          updatedAt: chatSessions.updatedAt,
        })
        .from(chatSessions)
        .where(eq(chatSessions.userId, userId))
        .orderBy(desc(chatSessions.updatedAt));
      return rows.map(toSummary);
    },
    async create(title) {
      const [row] = await db
        .insert(chatSessions)
        .values({ userId, title })
        .returning();
      return toSummary(row);
    },
    async load(id) {
      const [row] = await db
        .select()
        .from(chatSessions)
        .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
        .limit(1);
      if (!row) return null;
      const rows = await db
        .select({ role: chatMessages.role, content: chatMessages.content })
        .from(chatMessages)
        .where(eq(chatMessages.sessionId, id))
        .orderBy(asc(chatMessages.createdAt));
      return {
        session: { id: row.id, title: row.title },
        messages: rows.filter(
          (message) => message.role === "user" || message.role === "assistant",
        ) as ChatMessage[],
      };
    },
    async remove(id) {
      const [row] = await db
        .select({ id: chatSessions.id })
        .from(chatSessions)
        .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
        .limit(1);
      if (!row) return false;
      await db.delete(chatSessions).where(eq(chatSessions.id, id));
      return true;
    },
    async append(id, message) {
      await db.insert(chatMessages).values({
        sessionId: id,
        role: message.role,
        content: message.content,
      });
    },
  };
}

interface SupabaseSessionRow {
  id: string;
  title: string;
  messages: ChatMessage[] | null;
  updated_at: string;
}

function supabaseStore(session: AppSession): ChatStore {
  const base = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();
  const token = session.accessToken ?? "";

  const headers = {
    apikey: key,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  async function request(path: string, init?: RequestInit) {
    const response = await fetch(`${base}/rest/v1/chat_sessions${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers ?? {}) },
      cache: "no-store",
    });
    return response;
  }

  async function readRow(id: string): Promise<SupabaseSessionRow | null> {
    const response = await request(
      `?id=eq.${encodeURIComponent(id)}&select=id,title,messages,updated_at&limit=1`,
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as SupabaseSessionRow[];
    return rows[0] ?? null;
  }

  return {
    async list() {
      const response = await request(
        "?select=id,title,updated_at&order=updated_at.desc",
      );
      if (!response.ok) return [];
      const rows = (await response.json()) as SupabaseSessionRow[];
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        updatedAt: row.updated_at,
      }));
    },
    async create(title) {
      const response = await request("", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ title, messages: [] }),
      });
      if (!response.ok) throw new Error("Could not create the chat.");
      const rows = (await response.json()) as SupabaseSessionRow[];
      const row = rows[0];
      return { id: row.id, title: row.title, updatedAt: row.updated_at };
    },
    async load(id) {
      const row = await readRow(id);
      if (!row) return null;
      const messages = Array.isArray(row.messages) ? row.messages : [];
      return {
        session: { id: row.id, title: row.title },
        messages: messages.filter(
          (message) =>
            (message?.role === "user" || message?.role === "assistant") &&
            typeof message?.content === "string",
        ),
      };
    },
    async remove(id) {
      const response = await request(`?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      return response.ok;
    },
    async append(id, message) {
      const row = await readRow(id);
      if (!row) return;
      const existing = Array.isArray(row.messages) ? row.messages : [];
      const next = [...existing, message];
      await request(`?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ messages: next, updated_at: new Date().toISOString() }),
      });
    },
  };
}

export function getChatStore(session: AppSession): ChatStore {
  return session.kind === "supabase"
    ? supabaseStore(session)
    : betterAuthStore(session);
}
