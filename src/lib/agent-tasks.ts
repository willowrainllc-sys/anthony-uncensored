import "server-only";
import { randomUUID, createHash } from "node:crypto";

/**
 * AGENT-TASKS-1 — save task before execute, per owner.
 * Durable only when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are seated
 * AND migration 004_agent_tasks_approvals.sql has run in this app's own
 * project; otherwise honest warm-instance memory (labelled, never
 * claimed durable). Approval Allow/Deny lives in notifications-server;
 * Allow flips the saved task to done exactly once.
 */
export interface AgentTask {
  id: string; title: string; tool: string; status: string;
  args: Record<string, unknown>; result?: string | null; createdAt: string;
}
const mem = ((globalThis as Record<string, unknown>).__agentTasks ??=
  new Map<string, AgentTask & { owner: string }>()) as Map<string, AgentTask & { owner: string }>;
const sbUrl = () => (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const sbKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const hash = (a: unknown) => createHash("sha256").update(JSON.stringify(a ?? {})).digest("base64url");

async function sb(path: string, opts: RequestInit = {}) {
  const r = await fetch(`${sbUrl()}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: sbKey(), Authorization: `Bearer ${sbKey()}`,
      "content-type": "application/json", Prefer: "return=representation",
      ...(opts.headers as Record<string, string> | undefined) },
  });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return r.status === 204 ? null : r.json();
}
const ready = () => Boolean(sbUrl() && sbKey());
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const row = (r: any): AgentTask => ({ id: r.id, title: r.title, tool: r.tool,
  status: r.status, args: r.args || {}, result: r.result, createdAt: r.created_at });

export async function saveAgentTask(ownerKey: string, title: string) {
  const clean = title.slice(0, 160);
  if (ready()) {
    try {
      const rows = await sb("agent_tasks", { method: "POST", body: JSON.stringify({
        owner_key: ownerKey, title: clean, tool: "task/run",
        args: { title: clean }, args_hash: hash({ title: clean }),
        read_only: false, status: "needs_approval" }) });
      return { task: row(rows[0]), durable: true, store: "supabase" as const };
    } catch { /* table/env not seated: honest memory below */ }
  }
  const task = { id: randomUUID(), owner: ownerKey, title: clean, tool: "task/run",
    status: "needs_approval", args: { title: clean }, result: null,
    createdAt: new Date().toISOString() };
  mem.set(task.id, task);
  return { task, durable: false, store: "memory-warm-instance" as const };
}

export async function listAgentTasks(ownerKey: string) {
  if (ready()) {
    try {
      const rows = await sb(`agent_tasks?owner_key=eq.${encodeURIComponent(ownerKey)}&order=created_at.desc&limit=50`);
      return { tasks: rows.map(row), durable: true, store: "supabase" as const };
    } catch { /* fall through */ }
  }
  return { tasks: [...mem.values()].filter((t) => t.owner === ownerKey).reverse(),
    durable: false, store: "memory-warm-instance" as const };
}

/** Allow path: claim-once flip of the exact saved task. */
export async function completeAgentTask(ownerKey: string, id: string) {
  if (ready()) {
    try {
      const rows = await sb(
        `agent_tasks?id=eq.${encodeURIComponent(id)}&owner_key=eq.${encodeURIComponent(ownerKey)}&status=eq.needs_approval`,
        { method: "PATCH", body: JSON.stringify({ status: "done",
          result: "Approved — task saved for the agent to work.",
          decided_at: new Date().toISOString(), updated_at: new Date().toISOString() }) });
      if (rows?.length) return { ok: true, task: row(rows[0]), durable: true };
    } catch { /* fall through */ }
  }
  const t = mem.get(id);
  if (!t || t.owner !== ownerKey) return { ok: false, error: "Task not found." };
  if (t.status !== "needs_approval") return { ok: false, error: `Already ${t.status}.` };
  t.status = "done"; t.result = "Approved — task saved for the agent to work.";
  return { ok: true, task: t, durable: false };
}

export async function denyAgentTask(ownerKey: string, id: string) {
  if (ready()) {
    try {
      await sb(`agent_tasks?id=eq.${encodeURIComponent(id)}&owner_key=eq.${encodeURIComponent(ownerKey)}&status=eq.needs_approval`,
        { method: "PATCH", body: JSON.stringify({ status: "denied",
          result: "Denied — nothing ran.", decided_at: new Date().toISOString(),
          updated_at: new Date().toISOString() }) });
      return;
    } catch { /* fall through */ }
  }
  const t = mem.get(id);
  if (t && t.owner === ownerKey && t.status === "needs_approval") {
    t.status = "denied"; t.result = "Denied — nothing ran.";
  }
}
