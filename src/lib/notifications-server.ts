import "server-only";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_PREFS,
  type AppNotification,
  type ApprovalDetail,
  type NotificationCategory,
  type NotificationPrefs,
} from "./notifications";

/**
 * In-memory per-owner notification store (same honest pattern as the
 * Remote relay): warm-instance only, labelled in the UI. Durable table
 * is the follow-up; nothing here claims cross-instance persistence.
 * Approval execution runs ONLY after the signed-in owner taps Allow on
 * the exact card — no auto-allow, no bypass of provider/system cards.
 */

interface OwnerState {
  items: AppNotification[];
  prefs: NotificationPrefs;
  pushSubs: { endpoint: string; keys?: Record<string, string> }[];
}

const store = ((globalThis as Record<string, unknown>).__notifications ??=
  new Map<string, OwnerState>()) as Map<string, OwnerState>;

function state(ownerKey: string): OwnerState {
  let s = store.get(ownerKey);
  if (!s) {
    s = { items: [], prefs: structuredClone(DEFAULT_PREFS), pushSubs: [] };
    store.set(ownerKey, s);
  }
  return s;
}

const APPROVAL_TTL_MS = 30 * 60_000;

function expire(s: OwnerState) {
  const now = Date.now();
  for (const n of s.items) {
    if (
      n.approval?.status === "pending" &&
      now - new Date(n.createdAt).getTime() > APPROVAL_TTL_MS
    ) {
      n.approval.status = "expired";
    }
  }
}

export function listNotifications(ownerKey: string) {
  const s = state(ownerKey);
  expire(s);
  return {
    items: [...s.items].reverse().slice(0, 100),
    unread: s.items.filter((n) => !n.readAt).length,
    pendingApprovals: s.items.filter((n) => n.approval?.status === "pending").length,
    prefs: s.prefs,
    pushSubscriptions: s.pushSubs.length,
    pushConfigured: Boolean(
      process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
    ),
    vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || null,
    storage: "in-memory (warm instance); durable table pending",
  };
}

export function createNotification(
  ownerKey: string,
  input: {
    category: NotificationCategory;
    title: string;
    body: string;
    href?: string;
    approval?: ApprovalDetail;
  },
): AppNotification {
  const s = state(ownerKey);
  const n: AppNotification = {
    id: randomUUID(),
    kind: input.approval ? "approval" : "regular",
    category: input.category,
    title: input.title.slice(0, 160),
    body: input.body.slice(0, 600),
    href: input.href,
    createdAt: new Date().toISOString(),
    approval: input.approval,
  };
  s.items.push(n);
  if (s.items.length > 200) s.items.splice(0, s.items.length - 200);
  void sendPush(ownerKey, n).catch(() => {});
  return n;
}

/** Specific approval card for an agent write action. */
export function createApproval(
  ownerKey: string,
  detail: Omit<ApprovalDetail, "status">,
): AppNotification {
  return createNotification(ownerKey, {
    category: "agent-approval",
    title: `Allow this action? ${detail.action}`,
    body: `${detail.target} — review the exact arguments, then Allow or Deny. Nothing runs until you tap Allow.`,
    href: "/notifications",
    approval: { ...detail, status: "pending" },
  });
}

export function markRead(ownerKey: string, id?: string) {
  const s = state(ownerKey);
  const now = new Date().toISOString();
  for (const n of s.items) {
    if (!id || n.id === id) n.readAt ??= now;
  }
  return listNotifications(ownerKey);
}

export function savePrefs(ownerKey: string, prefs: Partial<NotificationPrefs>) {
  const s = state(ownerKey);
  s.prefs = {
    ...s.prefs,
    ...prefs,
    categories: { ...s.prefs.categories, ...(prefs.categories ?? {}) },
  };
  return s.prefs;
}

export function savePushSub(
  ownerKey: string,
  sub: { endpoint: string; keys?: Record<string, string> } | null,
) {
  const s = state(ownerKey);
  if (!sub) {
    s.pushSubs = [];
  } else if (!s.pushSubs.some((x) => x.endpoint === sub.endpoint)) {
    s.pushSubs.push(sub);
  }
  return s.pushSubs.length;
}

/**
 * Web Push send. Requires VAPID keys in deployment env
 * (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT) and the
 * `web-push` package; until both exist this is an honest no-op and
 * in-app + browser alerts carry notifications.
 */
async function sendPush(ownerKey: string, n: AppNotification) {
  const s = state(ownerKey);
  if (!s.prefs.push || s.pushSubs.length === 0) return;
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return;
  try {
    // Optional dependency, loaded only when push is configured.
    const webPush = (await import("web-push" as string).catch(() => null)) as {
      setVapidDetails: (subject: string, pub: string, priv: string) => void;
      sendNotification: (sub: unknown, payload: string) => Promise<unknown>;
    } | null;
    if (!webPush) return;
    webPush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:willow.rain.llc@gmail.com",
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    );
    const payload = JSON.stringify({
      title: n.title,
      body: n.body,
      href: n.href || "/notifications",
      tag: n.id,
    });
    await Promise.allSettled(
      s.pushSubs.map((sub) => webPush.sendNotification(sub, payload)),
    );
  } catch {
    /* push is best-effort; inbox remains source of truth */
  }
}

export async function decideApproval(
  ownerKey: string,
  id: string,
  decision: "allow" | "deny",
) {
  const s = state(ownerKey);
  expire(s);
  const n = s.items.find((x) => x.id === id);
  if (!n?.approval) return { ok: false, error: "Approval not found." };
  if (n.approval.status !== "pending") {
    return { ok: false, error: `Already ${n.approval.status}.`, item: n };
  }
  n.readAt ??= new Date().toISOString();
  n.approval.decidedAt = new Date().toISOString();

  if (decision === "deny") {
    if (n.approval.executor.type === "agent-task") {
      const { denyAgentTask } = await import("./agent-tasks");
      await denyAgentTask(ownerKey, n.approval.executor.taskId).catch(() => {});
    }
    n.approval.status = "denied";
    n.approval.result = "Denied by you — nothing ran.";
    return { ok: true, item: n };
  }

  // Allow: run exactly what the card showed, through the same approved
  // execution paths chat/connectors already use.
  try {
    const ex = n.approval.executor;
    let result: unknown;
    if (ex.type === "connector-tool") {
      const { executeTool } = await import("./connector-tools");
      const outcome = await executeTool(ex.tool, n.approval.args, { approved: true, ownerKey });
      if (!outcome.ok) throw new Error(outcome.error || "Tool failed.");
      result = outcome.result;
    } else if (ex.type === "mcp-tool") {
      const { callMcpTool } = await import("./mcp-server");
      const outcome = await callMcpTool(ex.server, ex.tool, n.approval.args, true, { ownerKey });
      if (!outcome.ok) throw new Error(outcome.error || "MCP tool failed.");
      result = outcome.result;
    } else if (ex.type === "agent-task") {
      const { completeAgentTask } = await import("./agent-tasks");
      const outcome = await completeAgentTask(ownerKey, ex.taskId);
      if (!outcome.ok) throw new Error(outcome.error || "Task decide failed.");
      result = { task: outcome.task, durable: outcome.durable,
        message: "Approved — task saved for the agent to work." };
    } else {
      result = { test: true, message: "Test approval allowed — pipeline verified." };
    }
    n.approval.status = "allowed";
    n.approval.result = JSON.stringify(result).slice(0, 600);
    createNotification(ownerKey, {
      category: "agent-result",
      title: `Done: ${n.approval.action}`,
      body: n.approval.result.slice(0, 300),
      href: "/notifications",
    });
    return { ok: true, item: n };
  } catch (error) {
    n.approval.status = "failed";
    n.approval.result = (error as Error).message.slice(0, 600);
    createNotification(ownerKey, {
      category: "agent-result",
      title: `Failed: ${n.approval.action}`,
      body: n.approval.result,
      href: "/notifications",
    });
    return { ok: false, error: n.approval.result, item: n };
  }
}
