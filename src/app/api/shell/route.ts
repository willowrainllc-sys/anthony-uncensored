import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { ensurePty, getShell, ptyRead, ptyResize, ptyWrite, resetShell, shellStatus } from "@/lib/shell";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const since = Number(request.nextUrl.searchParams.get("since") || 0);
  await ensurePty(session.user.id).catch(() => null);
  return Response.json({ ...shellStatus(session.user.id), ...ptyRead(session.user.id, since) });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  let command: unknown;
  try {
    const body = (await request.json()) as { command?: unknown; action?: string; data?: string; cols?: number; rows?: number };
    if (body.action === "input" && typeof body.data === "string") {
      await ptyWrite(session.user.id, body.data.slice(0, 4000));
      return Response.json({ ok: true });
    }
    if (body.action === "resize") {
      return Response.json({ ok: true, ...ptyResize(session.user.id, body.cols || 80, body.rows || 24) });
    }
    command = body.command;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof command !== "string" || !command.trim()) {
    return Response.json({ error: "Enter a command first." }, { status: 400 });
  }
  if (command.length > 4000) {
    return Response.json(
      { error: "Commands are limited to 4000 characters." },
      { status: 400 },
    );
  }

  const shell = getShell(session.user.id);
  try {
    const result = await shell.run(command);
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: (error as Error).message },
      { status: 409 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  resetShell(session.user.id);
  return Response.json({ ok: true });
}
