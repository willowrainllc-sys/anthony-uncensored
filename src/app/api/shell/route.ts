import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import {
  clearShellStateCookieValue,
  displayCwd,
  readShellState,
  runShellCommand,
  shellStateCookieValue,
  shellStatus,
} from "@/lib/shell";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Stateless terminal API. GET returns status + current prompt directory
 * immediately (no process spawn, no download) so the client can render a
 * prompt right away. POST { command } executes one line in real
 * PowerShell Core server-side and returns its output; cwd and small
 * workspace files persist via a signed httpOnly cookie, so requests may
 * land on any serverless instance.
 */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const state = readShellState(request.headers.get("cookie"), session.user.id);
  return Response.json({ ...shellStatus(session.user.id, state), output: "", seq: 0 });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  let command: unknown;
  try {
    const body = (await request.json()) as {
      command?: unknown;
      action?: string;
      data?: string;
    };
    if (body.action === "resize") {
      // Client renders locally; size is cosmetic in stateless mode.
      return Response.json({ ok: true });
    }
    if (body.action === "input" && typeof body.data === "string") {
      // Legacy line input: execute the submitted line statelessly.
      const line = body.data.replace(/[\r\n]+$/, "");
      command = line;
      if (!line.trim()) {
        const state = readShellState(request.headers.get("cookie"), session.user.id);
        return Response.json({ ok: true, output: "", cwd: displayCwd(state), exitCode: 0 });
      }
    } else {
      command = body.command;
    }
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

  const state = readShellState(request.headers.get("cookie"), session.user.id);
  try {
    const { result, state: nextState } = await runShellCommand(
      session.user.id,
      command,
      state,
    );
    const res = Response.json({ ok: true, ...result });
    res.headers.append("Set-Cookie", shellStateCookieValue(nextState, session.user.id));
    return res;
  } catch (error) {
    return Response.json(
      { error: (error as Error).message, output: (error as Error).message, cwd: displayCwd(state), exitCode: 1 },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const res = Response.json({ ok: true, cwd: "~" });
  res.headers.append("Set-Cookie", clearShellStateCookieValue());
  return res;
}
