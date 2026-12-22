import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import {
  createApproval,
  createNotification,
  decideApproval,
  listNotifications,
  markRead,
  savePrefs,
  savePushSub,
} from "@/lib/notifications-server";
import type { NotificationPrefs } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Inbox + prefs + push status for the signed-in owner. */
export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ ok: true, ...listNotifications(session.ownerKey) });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    id?: string;
    decision?: "allow" | "deny";
    prefs?: Partial<NotificationPrefs>;
    subscription?: { endpoint: string; keys?: Record<string, string> } | null;
  };

  switch (body.action) {
    case "decide": {
      if (!body.id || (body.decision !== "allow" && body.decision !== "deny")) {
        return Response.json({ error: "Missing id/decision." }, { status: 400 });
      }
      const outcome = await decideApproval(session.ownerKey, body.id, body.decision);
      return Response.json(
        { ...outcome, ...listNotifications(session.ownerKey) },
        { status: outcome.ok ? 200 : 400 },
      );
    }
    case "mark-read":
      return Response.json({ ok: true, ...markRead(session.ownerKey, body.id) });
    case "mark-all-read":
      return Response.json({ ok: true, ...markRead(session.ownerKey) });
    case "prefs":
      savePrefs(session.ownerKey, body.prefs ?? {});
      return Response.json({ ok: true, ...listNotifications(session.ownerKey) });
    case "push-subscribe":
      savePushSub(session.ownerKey, body.subscription ?? null);
      return Response.json({ ok: true, ...listNotifications(session.ownerKey) });
    case "test": {
      // Self-test: one regular notification + one specific approval card.
      createNotification(session.ownerKey, {
        category: "system",
        title: "Test notification",
        body: "Regular notifications are working — popups, inbox, and browser alerts follow your settings below.",
        href: "/notifications",
      });
      const approval = createApproval(session.ownerKey, {
        action: "Test agent action (no-op)",
        target: "Notifications self-test · nothing external runs",
        args: { test: true, note: "Allow runs only this no-op and posts a result." },
        executor: { type: "test" },
      });
      return Response.json({
        ok: true,
        approvalId: approval.id,
        ...listNotifications(session.ownerKey),
      });
    }
    default:
      return Response.json({ error: "Unknown action." }, { status: 400 });
  }
}
