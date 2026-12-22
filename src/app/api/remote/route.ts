import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { resolveSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Device { id: string; name: string; pairedAt: string; status: string }
async function readDevices(): Promise<Device[]> {
  try { return JSON.parse(Buffer.from((await cookies()).get("au-remote-devices")?.value || "", "base64url").toString("utf8")); } catch { return []; }
}
async function writeDevices(devices: Device[]) {
  (await cookies()).set("au-remote-devices", Buffer.from(JSON.stringify(devices)).toString("base64url"), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ devices: await readDevices(), signedIn: true });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const devices = await readDevices();
  if (body.action === "pair") {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    return Response.json({ code, note: "Enter this code in the desktop companion. Pairing completes when the companion connects back — not verified until then." });
  }
  if (body.action === "confirm-desktop") {
    const device = { id: crypto.randomUUID(), name: String(body.name || "My desktop").slice(0, 60), pairedAt: new Date().toISOString(), status: "awaiting companion connection" };
    await writeDevices([...devices, device]);
    return Response.json({ device });
  }
  if (body.action === "revoke") {
    await writeDevices(devices.filter(d => d.id !== body.id));
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
