import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { readSettings, writeSettings } from "@/lib/user-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ ok: true, settings: await readSettings() });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const settings = await writeSettings(body);
  return Response.json({ ok: true, settings });
}
