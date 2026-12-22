import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getChatStore } from "@/lib/chat-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  const result = await getChatStore(session).load(id);
  if (!result) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }

  return Response.json(result);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  const removed = await getChatStore(session).remove(id);
  if (!removed) {
    return Response.json({ error: "Chat not found." }, { status: 404 });
  }

  return Response.json({ ok: true });
}
