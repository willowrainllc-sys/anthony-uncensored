import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getShell, resetShell, shellStatus } from "@/lib/shell";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  return Response.json(shellStatus(session.user.id));
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  let command: unknown;
  try {
    const body = (await request.json()) as { command?: unknown };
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
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  resetShell(session.user.id);
  return Response.json({ ok: true });
}
