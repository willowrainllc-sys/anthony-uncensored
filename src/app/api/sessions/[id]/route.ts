import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { chatMessages, chatSessions } from "@/lib/chat-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadOwned(request: NextRequest, id: string, userId: string) {
  const [row] = await db
    .select()
    .from(chatSessions)
    .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  const chat = await loadOwned(request, id, session.user.id);
  if (!chat) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }

  const messages = await db
    .select({
      role: chatMessages.role,
      content: chatMessages.content,
    })
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, id))
    .orderBy(asc(chatMessages.createdAt));

  return Response.json({
    session: { id: chat.id, title: chat.title },
    messages: messages.filter(
      (message) => message.role === "user" || message.role === "assistant",
    ),
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  const chat = await loadOwned(request, id, session.user.id);
  if (!chat) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }

  await db.delete(chatSessions).where(eq(chatSessions.id, id));
  return Response.json({ ok: true });
}
