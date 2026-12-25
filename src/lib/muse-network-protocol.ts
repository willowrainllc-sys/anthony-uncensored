/**
 * MUSE-NETWORK-1 — Muse Network connector bridge protocol.
 *
 * Anthony wants Muse connectors on all apps, vice versa: this app can
 * propose tasks/shares to Muse, and Muse can propose tasks/shares back.
 * The connector was submitted Dec 24, 2026 and is REVIEW PENDING — it is
 * NOT approved by Muse and NOT connected. Until Muse approves it and a
 * real grant is seated, nothing here executes or shares externally:
 * every proposal lands as `pending`, a signed-in user approves or denies
 * it in-app, and even an approved item is only recorded as approved
 * (executed:false / shared:false) — never silently run or sent.
 *
 * No secrets cross this bridge: payloads are allowlisted and any
 * secret-looking field is rejected outright.
 */

export const MUSE_NETWORK_MARKER = "MUSE-NETWORK-1";
export const MUSE_NETWORK_STATUS = "review-pending" as const;
export const MUSE_NETWORK_STATUS_LABEL = "REVIEW PENDING";
export const MUSE_NETWORK_SUBMITTED = "2026-12-24";
export const MUSE_NETWORK_MCP_PATH = "/api/connector/mcp";
export const MUSE_NETWORK_STATUS_PATH = "/api/muse-network/status";
export const MUSE_NETWORK_TASKS_PATH = "/api/muse-network/tasks";
export const MUSE_NETWORK_SHARE_PATH = "/api/muse-network/share";

export type MuseAppId = "anthony-uncensored" | "freechat-uncensored";

export interface MuseAppLabel {
  appId: MuseAppId;
  appName: string;
  domain: string;
}

/** Per-app label: same repo serves both domains, label follows the host. */
export function museAppLabelForHost(host: string | null | undefined): MuseAppLabel {
  const h = (host ?? "").toLowerCase();
  if (h.includes("freechatuncensored")) {
    return { appId: "freechat-uncensored", appName: "FreeChat Uncensored", domain: "freechatuncensored.com" };
  }
  return { appId: "anthony-uncensored", appName: "Anthony Uncensored", domain: "anthonyuncensored.com" };
}

export type MuseProposalKind = "task" | "share";
export type MuseProposalStatus = "pending" | "approved" | "denied";

export interface MuseProposal {
  id: string;
  kind: MuseProposalKind;
  appId: MuseAppId;
  title: string;
  summary: string | null;
  resourceType: string | null;
  resourceRef: string | null;
  status: MuseProposalStatus;
  /** Bridge never executes: approval only records the decision. */
  executed: false;
  /** Bridge never shares externally while review is pending. */
  shared: false;
  createdAt: string;
  decidedAt: string | null;
  note: string;
}

const SECRET_KEY_RE =
  /(pass(word|wd)?|secret|token|api[-_]?key|credential|authorization|cookie|private[-_]?key|session[-_]?key)/i;

export function findSecretField(value: unknown, path = ""): string | null {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findSecretField(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_RE.test(key)) return path ? `${path}.${key}` : key;
      const hit = findSecretField(v, path ? `${path}.${key}` : key);
      if (hit) return hit;
    }
  }
  return null;
}

export interface MuseProposalInput {
  title: string;
  summary: string | null;
  resourceType: string | null;
  resourceRef: string | null;
}

const clean = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

/** Allowlist validation. Returns an error string, or the clean input. */
export function validateMuseProposal(
  kind: MuseProposalKind,
  body: unknown,
): { input: MuseProposalInput } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Send a JSON object with a title." };
  }
  const secretField = findSecretField(body);
  if (secretField) {
    return {
      error: `Field "${secretField}" looks like a secret. Secrets never cross the Muse Network bridge — remove it and retry.`,
    };
  }
  const b = body as Record<string, unknown>;
  const title = clean(b.title, 160);
  if (!title) return { error: "A title is required." };
  const resourceRef = kind === "share" ? clean(b.resourceRef, 300) : null;
  if (resourceRef && /[?&](token|key|secret|password)=/i.test(resourceRef)) {
    return { error: "resourceRef must not carry a token/key/secret in its URL." };
  }
  return {
    input: {
      title,
      summary: clean(b.summary, 1000),
      resourceType: kind === "share" ? clean(b.resourceType, 60) : null,
      resourceRef,
    },
  };
}

export function museNetworkStatus(host: string | null | undefined) {
  const app = museAppLabelForHost(host);
  return {
    ok: true,
    marker: MUSE_NETWORK_MARKER,
    connector: "Muse Network",
    appId: app.appId,
    appName: app.appName,
    domain: app.domain,
    status: MUSE_NETWORK_STATUS,
    statusLabel: MUSE_NETWORK_STATUS_LABEL,
    submitted: MUSE_NETWORK_SUBMITTED,
    approved: false,
    connected: false,
    detail:
      "Submitted Dec 24, 2026, awaiting Muse review. Not approved and not connected yet — no Muse grant is seated, so nothing executes or shares externally.",
    mcpEndpoint: `https://${app.domain}${MUSE_NETWORK_MCP_PATH}`,
    bridge: {
      status: MUSE_NETWORK_STATUS_PATH,
      tasks: MUSE_NETWORK_TASKS_PATH,
      share: MUSE_NETWORK_SHARE_PATH,
      approvalGate:
        "Every task/share proposal starts pending. A signed-in user approves or denies it in-app (PATCH with {id, decision}). No execute and no external share without approval; while review is pending, approval only records the decision (executed:false, shared:false).",
      auth: "Tasks/share require a signed-in session in this app. Inbound proposals from Muse stay disabled until Muse approves the connector and a grant is seated.",
      secrets: "Secret-looking fields are rejected. No passwords, tokens, API keys or cookies cross this bridge.",
      store: "memory-warm-instance (honest: pending proposals are not durable across restarts until a database table is seated)",
    },
  };
}
