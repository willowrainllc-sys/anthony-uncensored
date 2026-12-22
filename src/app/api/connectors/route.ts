import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { CONNECTOR_CATALOG } from "@/lib/connectors-catalog";
import {
  envConnected,
  getConnectorKey,
  readVault,
  removeConnector,
  saveConnectorKey,
  testConnector,
} from "@/lib/connectors-vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireSession(request: NextRequest) {
  return resolveSession(request.headers);
}

export async function GET(request: NextRequest) {
  const session = await requireSession(request);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const vault = await readVault();
  const connectors = CONNECTOR_CATALOG.map((c) => ({
    ...c,
    status: envConnected(c.id)
      ? "connected-env"
      : vault[c.id]
        ? vault[c.id].verified
          ? "connected"
          : "saved-unverified"
        : c.wired
          ? "needs-login"
          : "coming-soon",
  }));
  return Response.json({ ok: true, connectors });
}

export async function POST(request: NextRequest) {
  const session = await requireSession(request);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    apiKey?: string;
    action?: string;
  };
  const def = CONNECTOR_CATALOG.find((c) => c.id === body.id);
  if (!def) return Response.json({ error: "Unknown connector." }, { status: 400 });

  if (body.action === "test") {
    const key = await getConnectorKey(def.id);
    if (!key) return Response.json({ error: "Not connected." }, { status: 400 });
    const result = await testConnector(def.id, key);
    if (result.verified) await saveConnectorKey(def.id, key, true);
    return Response.json({ ok: result.verified, note: result.note });
  }

  if (!def.wired) {
    return Response.json(
      { error: `${def.name} OAuth connect is coming soon. Core connectors are wired first.` },
      { status: 501 },
    );
  }
  const apiKey = body.apiKey?.trim();
  if (!apiKey) return Response.json({ error: "Paste an API key to connect." }, { status: 400 });
  const result = await testConnector(def.id, apiKey);
  await saveConnectorKey(def.id, apiKey, result.verified);
  return Response.json({ ok: true, verified: result.verified, note: result.note });
}

export async function DELETE(request: NextRequest) {
  const session = await requireSession(request);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return Response.json({ error: "Missing id." }, { status: 400 });
  await removeConnector(body.id);
  return Response.json({ ok: true });
}
