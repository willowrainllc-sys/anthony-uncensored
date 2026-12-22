import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import {
  REMOTE_COMMANDS, claimPairCode, createPairCode, deviceByToken,
  devicesForOwner, publicDevice, queueCommand, revokeDevice,
  type RemoteCommandType,
} from "@/lib/remote-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Remote companion relay API.
 * Owner (signed-in): GET devices, POST pair/command/revoke.
 * Device (extension/companion, bearer device token): POST claim/poll/ack.
 * CORS is open for the device actions only — they authenticate by the
 * one-time pairing code / device token, never by cookies.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const json = (body: unknown, status = 200, cors = false) =>
  Response.json(body, { status, headers: cors ? CORS : undefined });

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return json({ error: "Sign in first." }, 401);
  return json({
    devices: devicesForOwner(session.ownerKey).map(publicDevice),
    signedIn: true,
    relay: "in-memory (warm instance); durable table pending",
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: string; code?: string; name?: string; kind?: string;
    id?: string; deviceId?: string; type?: string;
    args?: Record<string, unknown>; commandId?: string;
    ok?: boolean; result?: string; wait?: number;
  };

  // ---- Device actions (no session; code/token auth) ----
  if (body.action === "claim") {
    const claimed = claimPairCode(
      String(body.code || ""), String(body.name || ""),
      body.kind === "companion" ? "companion" : "extension",
    );
    if (!claimed) return json({ error: "Pairing code invalid or expired. Get a fresh code at /remote." }, 401, true);
    return json({
      ok: true, deviceId: claimed.device.id, token: claimed.token,
      name: claimed.device.name,
      note: "Paired. Keep this token in the extension/companion only.",
    }, 200, true);
  }

  if (body.action === "poll" || body.action === "ack") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const device = deviceByToken(token);
    if (!device) return json({ error: "Device token invalid or revoked. Pair again." }, 401, true);
    device.lastSeen = new Date().toISOString();

    if (body.action === "ack") {
      const command = device.commands.find((c) => c.id === body.commandId);
      if (command) {
        command.status = body.ok ? "done" : "error";
        command.result = String(body.result ?? "").slice(0, 1_000_000);
        command.finishedAt = new Date().toISOString();
      }
      return json({ ok: true }, 200, true);
    }

    // Long-poll up to ~20s for queued commands.
    const waitMs = Math.min(Math.max(Number(body.wait) || 0, 0), 20_000);
    const deadline = Date.now() + waitMs;
    for (;;) {
      device.lastSeen = new Date().toISOString();
      const queued = device.commands.filter((c) => c.status === "queued");
      if (queued.length > 0) {
        for (const c of queued) c.status = "sent";
        return json({
          ok: true, deviceId: device.id,
          commands: queued.map((c) => ({ id: c.id, type: c.type, args: c.args })),
        }, 200, true);
      }
      if (Date.now() >= deadline) return json({ ok: true, deviceId: device.id, commands: [] }, 200, true);
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  // ---- Owner actions (signed-in) ----
  const session = await resolveSession(request.headers);
  if (!session) return json({ error: "Sign in first." }, 401);

  if (body.action === "pair") {
    const { code, expiresAt } = createPairCode(session.ownerKey);
    return json({
      code, expiresAt,
      note: "Enter this code in the browser extension or desktop companion within 10 minutes. It works once.",
    });
  }
  if (body.action === "command") {
    const type = body.type as RemoteCommandType;
    if (!REMOTE_COMMANDS.includes(type)) return json({ error: "Unknown command type." }, 400);
    const args = body.args ?? {};
    if (type === "open_url" && !/^https?:\/\//.test(String(args.url || ""))) {
      return json({ error: "open_url needs an http(s) url." }, 400);
    }
    const command = queueCommand(session.ownerKey, String(body.deviceId || ""), type, args);
    if (!command) return json({ error: "Device not found for your account." }, 404);
    return json({ ok: true, command: { id: command.id, type: command.type, status: command.status } });
  }
  if (body.action === "revoke") {
    return json({ ok: revokeDevice(session.ownerKey, String(body.id || "")) });
  }
  if (body.action === "confirm-desktop") {
    return json({
      error: "Pair with a code instead: Get pairing code, then enter it in the extension/companion. That verifies the device actually connected.",
    }, 400);
  }
  return json({ error: "Unknown action." }, 400);
}
