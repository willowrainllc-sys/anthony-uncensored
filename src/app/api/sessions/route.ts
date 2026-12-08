import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { chatSessions } from "@/lib/chat-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  const rows = await db
    .select({
      id: chatSessions.id,
      title: chatSessions.title,
      updatedAt: chatSessions.updatedAt,
    })
    .from(chatSessions)
    .where(eq(chatSessions.userId, session.user.id))
    .orderBy(desc(chatSessions.updatedAt));

  return Response.json({
    sessions: rows.map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  const [row] = await db
    .insert(chatSessions)
    .values({ userId: session.user.id, title: "New chat" })
    .returning();

  return Response.json({
    session: {
      id: row.id,
      title: row.title,
      updatedAt: row.updatedAt.toISOString(),
    },
  });
}
