// BRIDGE-1 (2026-12-25): Vision (Visio) <-> big-three bridge, Anthony/FreeChat side.
// Shared shape with ASI src-project/api/bridge.ts and Vision server.js.
// Env ONLY: BRIDGE_TOKEN (shared secret, never returned/logged) and
// VISION_BRIDGE_URL (public/tunnel base URL of Vision, e.g. https://vision.example
// — Vercel cannot reach Vision's localhost:8787, so no fake default).
// Honest states: seated=false + 503 BRIDGE_NOT_SEATED until BOTH env vars seat.
// Inbound inbox is in-memory only (durable:false) — ack != persisted task queue.
export const BRIDGE_MARKER = "BRIDGE-1";
export const bridgeToken = () => String(process.env.BRIDGE_TOKEN || "").trim();
export const visionBase = () => String(process.env.VISION_BRIDGE_URL || "").trim().replace(/\/+$/, "");
export const bridgeSeated = () => bridgeToken().length > 0 && /^https?:\/\//.test(visionBase());
export const bridgeMissing = () => [
  ...(bridgeToken() ? [] : ["BRIDGE_TOKEN"]),
  ...(visionBase() ? [] : ["VISION_BRIDGE_URL"]),
];
const appName = () =>
  `${process.env.NEXT_PUBLIC_APP_NAME || ""} ${process.env.VERCEL_PROJECT_PRODUCTION_URL || ""}`.toLowerCase().includes("freechat")
    ? "freechat-uncensored" : "anthony-uncensored";

// Inbound (Vision -> this app) memory inbox.
type BridgeItem = { id: string; kind: "task" | "message"; from: string; title: string; body: string; at: string; status: "received" };
const inbox: BridgeItem[] = [];
export const bridgeInbox = () => inbox.slice(-50);

export function bridgeStatus(peerReachable: boolean | null = null, peer: unknown = null) {
  return {
    ok: true, marker: BRIDGE_MARKER, app: appName(), peer: "vision-visio",
    seated: bridgeSeated(), missingEnv: bridgeMissing(), envNames: ["BRIDGE_TOKEN", "VISION_BRIDGE_URL"],
    peerBaseConfigured: !!visionBase(), peerReachable, peerStatus: peer,
    inbox: { count: inbox.length, durable: false, note: "in-memory only; resets on redeploy/cold start" },
    label: bridgeSeated()
      ? (peerReachable ? "VISION BRIDGE LIVE" : "VISION BRIDGE SEATED - PEER NOT VERIFIED")
      : `VISION BRIDGE NOT SEATED - set ${bridgeMissing().join(" + ")} env`,
    routes: ["GET /api/bridge/vision", "POST /api/bridge/vision {action:task|message,title,body}",
             "GET /api/bridge/bigthree (Bearer BRIDGE_TOKEN)", "POST /api/bridge/bigthree {action:task|message,title,body,from} (Bearer)"],
  };
}

export async function probeVision() {
  if (!bridgeSeated()) return { reachable: null as boolean | null, peer: null as unknown };
  try {
    const r = await fetch(`${visionBase()}/api/bridge/vision?action=status`, {
      headers: { Authorization: `Bearer ${bridgeToken()}` }, cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json().catch(() => null);
    return { reachable: r.ok && !!(j as any)?.ok, peer: j };
  } catch { return { reachable: false, peer: null }; }
}

export async function sendToVision(input: { action?: string; title?: string; body?: string; text?: string }) {
  if (!bridgeSeated())
    return { status: 503, body: { ok: false, marker: BRIDGE_MARKER, code: "BRIDGE_NOT_SEATED", seated: false,
      missingEnv: bridgeMissing(), error: `Vision bridge not seated - set ${bridgeMissing().join(" + ")} env in Vercel Production. Nothing sent.` } };
  const kind = input.action === "message" ? "message" : "task";
  const body = String(input.body || input.text || "").slice(0, 8000);
  if (!body) return { status: 400, body: { ok: false, error: "body/text required" } };
  try {
    const r = await fetch(`${visionBase()}/api/bridge/vision`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${bridgeToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: kind, from: appName(), title: String(input.title || "").slice(0, 200), body }),
    });
    const j = await r.json().catch(() => ({}));
    return { status: r.ok ? 200 : 502, body: { ok: r.ok, marker: BRIDGE_MARKER, sentTo: "vision-visio", kind, peer: j,
      error: r.ok ? null : `Vision bridge HTTP ${r.status}` } };
  } catch (e: any) {
    return { status: 502, body: { ok: false, marker: BRIDGE_MARKER, seated: true, peerReachable: false,
      error: `Vision unreachable at VISION_BRIDGE_URL: ${String(e?.message || e).slice(0, 200)}` } };
  }
}

// Inbound auth: 503 when token unseated (never open), 401 on mismatch.
export function inboundAuth(authHeader: string | null): { status: number; body: unknown } | null {
  if (!bridgeToken())
    return { status: 503, body: { ok: false, marker: BRIDGE_MARKER, code: "BRIDGE_NOT_SEATED", seated: false,
      missingEnv: ["BRIDGE_TOKEN"], error: "BRIDGE_TOKEN env not seated - inbound bridge closed." } };
  if (authHeader !== `Bearer ${bridgeToken()}`)
    return { status: 401, body: { ok: false, marker: BRIDGE_MARKER, error: "Bearer BRIDGE_TOKEN required" } };
  return null;
}

export function receiveFromVision(input: { action?: string; title?: string; body?: string; text?: string; from?: string }) {
  const kind = input.action === "message" ? "message" : "task";
  const body = String(input.body || input.text || "").slice(0, 8000);
  if (!body) return { status: 400, body: { ok: false, error: "body/text required" } };
  const item: BridgeItem = { id: `br-${Date.now().toString(36)}-${inbox.length + 1}`, kind,
    from: String(input.from || "vision-visio").slice(0, 80), title: String(input.title || "").slice(0, 200),
    body, at: new Date().toISOString(), status: "received" };
  inbox.push(item); if (inbox.length > 200) inbox.splice(0, inbox.length - 200);
  return { status: 200, body: { ok: true, marker: BRIDGE_MARKER, app: appName(), ack: item.id, kind,
    status: "received", durable: false, inboxCount: inbox.length } };
}
