import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { getChatStore } from "@/lib/chat-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  const sessions = await getChatStore(session).list();
  return Response.json({ sessions });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const created = await getChatStore(session).create("New chat");
    return Response.json({ session: created });
  } catch {
    return Response.json(
      { error: "Could not create the chat." },
      { status: 500 },
    );
  }
}
