import crypto from "crypto";

/**
 * Server-minted, single-use approval tokens for write tools.
 *
 * Replaces the client-asserted `approved: true` flag on the HTTP routes:
 * any script holding a session cookie could previously set that boolean
 * and run write tools with no human confirmation step at all.
 *
 * Flow: POST a write tool without a token -> 409 { needsApproval,
 * approvalToken, summary }. The UI shows the exact tool + arguments and,
 * only after the user confirms, re-POSTs with the token. The token is
 * HMAC-signed and bound to owner + tool + a hash of the exact arguments,
 * expires in 10 minutes, and is single-use (nonce consumed on verify;
 * in-memory per instance — best effort across serverless instances, the
 * signature/expiry/args binding hold regardless).
 *
 * This does not make a stolen session safe (nothing client-side can);
 * it guarantees a deliberate second, args-bound confirmation request
 * that the chat/agent router never makes on its own, and that approved
 * arguments cannot be swapped after confirmation.
 *
 * Server-internal callers that already hold a human approval (the chat
 * approval-card executor) may still pass `approved: true` to
 * executeTool/callMcpTool directly — that flag is no longer accepted
 * from HTTP request bodies.
 */

const TTL_MS = 10 * 60 * 1000;
const consumedNonces = new Map<string, number>();

function signingKey(): Buffer | null {
  const secret =
    process.env.CONNECTORS_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "";
  if (!secret) return null;
  // Domain-separate from the vault encryption key.
  return crypto.createHash("sha256").update(`tool-approval:${secret}`).digest();
}

/** Stable hash of tool arguments (key order independent). */
export function argsHash(args: Record<string, unknown>): string {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, canonical(v)]),
      );
    }
    return value;
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(canonical(args ?? {})))
    .digest("base64url");
}

interface ApprovalPayload {
  owner: string;
  tool: string;
  args: string;
  exp: number;
  nonce: string;
}

export function mintApprovalToken(
  ownerKey: string,
  toolId: string,
  args: Record<string, unknown>,
  now: number = Date.now(),
): string | null {
  const key = signingKey();
  if (!key || !ownerKey) return null;
  const payload: ApprovalPayload = {
    owner: ownerKey,
    tool: toolId,
    args: argsHash(args),
    exp: now + TTL_MS,
    nonce: crypto.randomBytes(16).toString("base64url"),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyApprovalToken(
  token: string | undefined,
  ownerKey: string,
  toolId: string,
  args: Record<string, unknown>,
  now: number = Date.now(),
): boolean {
  const key = signingKey();
  if (!key || !token || !ownerKey) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  const expected = crypto.createHmac("sha256", key).update(body).digest("base64url");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  let payload: ApprovalPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ApprovalPayload;
  } catch {
    return false;
  }
  if (payload.owner !== ownerKey || payload.tool !== toolId) return false;
  if (payload.args !== argsHash(args)) return false;
  if (!Number.isFinite(payload.exp) || payload.exp < now) return false;
  // Single-use: consume the nonce; prune expired ones opportunistically.
  for (const [nonce, exp] of consumedNonces) {
    if (exp < now) consumedNonces.delete(nonce);
  }
  if (consumedNonces.has(payload.nonce)) return false;
  consumedNonces.set(payload.nonce, payload.exp);
  return true;
}
