import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { CONNECTOR_CATALOG } from "@/lib/connectors-catalog";
import {
  API_KEY_URLS,
  OAUTH_PROVIDERS,
  oauthReady,
} from "@/lib/connectors-oauth";
import { getBillingStatus } from "@/lib/billing";
import {
  BLOCKED_CONNECTORS,
  CONNECTORS_WIRED_MARKER,
  connectorSetup,
} from "@/lib/connectors-setup";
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
  const vault = await readVault(session.ownerKey);
  // Deployment env credentials belong to the owner: only admins see
  // them as connected; other users connect their own account/key.
  const access = await getBillingStatus(session).catch(() => null);
  const allowEnv = access?.reason === "admin";
  const connectors = CONNECTOR_CATALOG.map((c) => {
    const setup = connectorSetup(c.id);
    return {
    ...c,
    // CONNECTORS-WIRED-1 setup surface: logo, auth type, exact missing
    // env NAMES (never values), both-domain redirect URIs, checklist,
    // exact block reason, and agent tool ids for this connector.
    logoUrl: setup?.logoUrl ?? null,
    authType: setup?.authType ?? c.auth,
    missingEnv: setup?.missingEnv ?? [],
    redirectUris: setup?.redirectUris ?? [],
    setupChecklist: setup?.setupChecklist ?? [],
    blockedReason: setup?.blockedReason ?? null,
    toolIds: setup?.tools ?? [],
    // How Connect works for this entry, Muse-style:
    // oauth -> provider login/workspace/permissions/grant/callback;
    // api-key -> paste a key (encrypted, live-tested where wired).
    // Unsupported OAuth entries (Evernote OAuth1) use the paste-token
    // path; showing one-tap Connect would bounce forever on needs-setup.
    connectMethod: BLOCKED_CONNECTORS[c.id]
      ? "blocked"
      : OAUTH_PROVIDERS[c.id] && !OAUTH_PROVIDERS[c.id].unsupported
        ? "oauth"
        : "api-key",
    unsupported: OAUTH_PROVIDERS[c.id]?.unsupported ?? null,
    oauthReady: oauthReady(c.id),
    // Missing env NAMES + redirect URIs are owner setup info (no values).
    mcpUrl: OAUTH_PROVIDERS[c.id]?.mcpUrl ?? null,
    apiKeyUrl: API_KEY_URLS[c.id] ?? null,
    accountLabel: vault[c.id]?.label ?? null,
    status: allowEnv && envConnected(c.id)
      ? "connected-env"
      : vault[c.id]
        ? vault[c.id].verified
          ? "connected"
          : "saved-unverified"
        : OAUTH_PROVIDERS[c.id] && !OAUTH_PROVIDERS[c.id].unsupported && !oauthReady(c.id)
          ? "needs-setup"
          : BLOCKED_CONNECTORS[c.id]
            ? "blocked"
            : c.id === "plaid"
              ? "needs-setup"
              : "needs-login",
    };
  });
  return Response.json({ ok: true, marker: CONNECTORS_WIRED_MARKER, connectors });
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
  if (BLOCKED_CONNECTORS[def.id]) {
    // No fake paste-token path for connectors with no real token API.
    return Response.json({ error: BLOCKED_CONNECTORS[def.id] }, { status: 400 });
  }

  if (body.action === "test") {
    const key = await getConnectorKey(def.id, session.ownerKey);
    if (!key) return Response.json({ error: "Not connected." }, { status: 400 });
    const result = await testConnector(def.id, key);
    // Do not re-save an OAuth entry as an api-key entry: that would drop
    // its refresh token, expiry, and account label from the vault.
    const existing = (await readVault(session.ownerKey))[def.id];
    if (result.verified && existing?.kind !== "oauth") {
      await saveConnectorKey(def.id, key, true, session.ownerKey);
    }
    return Response.json({ ok: result.verified, note: result.note });
  }

  // Every catalog entry has a connect path: paste an API key / personal
  // access token (encrypted server-side). Core connectors also live-test.
  const apiKey = body.apiKey?.trim();
  if (!apiKey) return Response.json({ error: "Paste an API key to connect." }, { status: 400 });
  const existingEntry = (await readVault(session.ownerKey))[def.id];
  if (existingEntry?.kind === "oauth" && body.action !== "replace") {
    return Response.json({ error: "Already connected by login grant. Disconnect first to switch to an API key." }, { status: 409 });
  }
  const result = await testConnector(def.id, apiKey);
  await saveConnectorKey(def.id, apiKey, result.verified, session.ownerKey);
  return Response.json({ ok: true, verified: result.verified, note: result.note });
}

export async function DELETE(request: NextRequest) {
  const session = await requireSession(request);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return Response.json({ error: "Missing id." }, { status: 400 });
  await removeConnector(body.id, session.ownerKey);
  return Response.json({ ok: true });
}
