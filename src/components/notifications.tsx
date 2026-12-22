"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CATEGORY_LABELS,
  type AppNotification,
  type NotificationCategory,
  type NotificationPrefs,
} from "@/lib/notifications";

interface InboxState {
  items: AppNotification[];
  unread: number;
  pendingApprovals: number;
  prefs: NotificationPrefs;
  pushSubscriptions: number;
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  storage: string;
}

function brand() {
  const freechat =
    typeof document !== "undefined" &&
    document.documentElement.dataset.brand === "freechat";
  return freechat
    ? { accent: "#a3e635", onAccent: "#0a0a0a", panel: "#111112", text: "#f5f5f4", muted: "#a3a3a3", radius: 4, name: "FreeChat" }
    : { accent: "#2563eb", onAccent: "#ffffff", panel: "#0b1220", text: "#e2e8f0", muted: "#94a3b8", radius: 14, name: "Anthony" };
}

async function api(body?: Record<string, unknown>): Promise<InboxState | null> {
  const res = await fetch("/api/notifications", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  }).catch(() => null);
  if (!res || !res.ok) return null;
  return (await res.json().catch(() => null)) as InboxState | null;
}

/**
 * Global notification layer, mounted in the root layout for both apps:
 * specific approval cards pop up like Muse's (Allow/Deny, exact args,
 * never auto-allowed) and regular notifications toast per user prefs.
 * Signed-out visitors see nothing (API 401 is silent).
 */
export function NotificationCenter() {
  const [state, setState] = useState<InboxState | null>(null);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [dismissedApproval, setDismissedApproval] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const b = brand();

  const refresh = useCallback(async () => {
    const next = await api();
    if (!next) return;
    setState(next);
    if (seen.current === null) {
      seen.current = new Set(next.items.map((n) => n.id));
      return;
    }
    const fresh = next.items.filter((n) => !seen.current!.has(n.id));
    for (const n of fresh) seen.current.add(n.id);
    const regular = fresh.filter(
      (n) => n.kind === "regular" && next.prefs.categories[n.category],
    );
    if (regular.length && next.prefs.popups) {
      setToasts((t) => [...regular, ...t].slice(0, 3));
      for (const n of regular) {
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), 8000);
      }
    }
    if (
      fresh.length &&
      next.prefs.browserAlerts &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      for (const n of fresh) {
        try {
          new Notification(n.title, { body: n.body, tag: n.id, icon: "/icon-192.png" });
        } catch { /* browser alert is best-effort */ }
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 12_000);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => clearInterval(timer);
  }, [refresh]);

  const pending = state?.items.find(
    (n) => n.approval?.status === "pending" && n.id !== dismissedApproval,
  );
  const showApproval = Boolean(pending && state?.prefs.approvalPopups);

  async function decide(id: string, decision: "allow" | "deny") {
    const next = await api({ action: "decide", id, decision });
    if (next) {
      seen.current = new Set(next.items.map((n) => n.id));
      setState(next);
    } else {
      void refresh();
    }
  }

  return (
    <>
      {/* Regular notification toasts */}
      <div
        aria-live="polite"
        style={{
          position: "fixed", right: 12, bottom: 84, zIndex: 90,
          display: "flex", flexDirection: "column", gap: 8,
          width: "min(22rem, calc(100vw - 24px))",
        }}
      >
        {toasts.map((n) => (
          <a
            key={n.id}
            href={n.href || "/notifications"}
            style={{
              background: b.panel, color: b.text, border: `1px solid ${b.accent}66`,
              borderRadius: b.radius, padding: "10px 12px", textDecoration: "none",
              boxShadow: "0 10px 30px rgba(0,0,0,.45)",
            }}
          >
            <strong style={{ display: "block", fontSize: 14 }}>{n.title}</strong>
            <span style={{ fontSize: 13, color: b.muted }}>{n.body}</span>
          </a>
        ))}
      </div>

      {/* Specific approval card — Allow/Deny, exact action + arguments */}
      {showApproval && pending?.approval && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={`Approval needed: ${pending.approval.action}`}
          style={{
            position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.55)",
            display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 12,
          }}
        >
          <div
            style={{
              background: b.panel, color: b.text, width: "min(30rem, 100%)",
              border: `1px solid ${b.accent}88`, borderRadius: b.radius + 4,
              padding: 18, boxShadow: "0 20px 60px rgba(0,0,0,.6)",
              maxHeight: "85dvh", overflowY: "auto",
            }}
          >
            <p style={{ margin: 0, fontSize: 12, letterSpacing: 1, color: b.accent, textTransform: "uppercase" }}>
              {b.name} · Needs approval
            </p>
            <h2 style={{ margin: "6px 0 4px", fontSize: 18 }}>
              Allow this action? {pending.approval.action}
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: b.muted }}>{pending.approval.target}</p>
            <pre
              style={{
                margin: "12px 0", padding: 12, fontSize: 12, whiteSpace: "pre-wrap",
                wordBreak: "break-word", background: "rgba(127,127,127,.12)",
                borderRadius: b.radius,
              }}
            >
              {JSON.stringify(pending.approval.args, null, 2)}
            </pre>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: b.muted }}>
              Nothing runs until you tap Allow. Approvals are never automatic,
              and provider/system approval cards still apply where they exist.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => void decide(pending.id, "allow")}
                style={{
                  flex: 1, minHeight: 48, border: 0, borderRadius: b.radius,
                  background: b.accent, color: b.onAccent, fontWeight: 700, fontSize: 16,
                }}
              >
                Allow
              </button>
              <button
                type="button"
                onClick={() => void decide(pending.id, "deny")}
                style={{
                  flex: 1, minHeight: 48, borderRadius: b.radius, fontSize: 16,
                  background: "transparent", color: b.text,
                  border: `1px solid ${b.muted}88`,
                }}
              >
                Deny
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDismissedApproval(pending.id)}
              style={{
                marginTop: 10, width: "100%", minHeight: 40, background: "transparent",
                border: 0, color: b.muted, fontSize: 14,
              }}
            >
              Decide later in Notifications
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Settings + inbox for /notifications (both brands, themed). */
export function NotificationSettings() {
  const [state, setState] = useState<InboxState | null>(null);
  const [note, setNote] = useState("");
  const b = brand();

  const refresh = useCallback(async () => setState(await api()), []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function update(body: Record<string, unknown>, message?: string) {
    const next = await api(body);
    if (next) setState(next);
    if (message) setNote(message);
  }

  async function toggleBrowserAlerts(on: boolean) {
    if (on && typeof Notification !== "undefined" && Notification.permission === "default") {
      await Notification.requestPermission().catch(() => {});
    }
    await update(
      { action: "prefs", prefs: { browserAlerts: on } },
      on && typeof Notification !== "undefined" && Notification.permission !== "granted"
        ? "Browser permission not granted — allow notifications for this site in your browser settings."
        : undefined,
    );
  }

  async function togglePush(on: boolean) {
    if (!on) {
      await update({ action: "push-subscribe", subscription: null });
      await update({ action: "prefs", prefs: { push: false } }, "Push off.");
      return;
    }
    if (!state?.pushConfigured || !state.vapidPublicKey) {
      setNote("Web Push needs VAPID keys seated in this deployment's env (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY). In-app popups and browser alerts work now.");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("permission");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(state.vapidPublicKey),
      });
      await update({ action: "push-subscribe", subscription: sub.toJSON() });
      await update({ action: "prefs", prefs: { push: true } }, "Push on for this device.");
    } catch {
      setNote("Push could not be enabled on this device/browser.");
    }
  }

  if (!state) {
    return <p>Sign in to see notifications and settings.</p>;
  }
  const prefs = state.prefs;
  const toggle = (
    label: string,
    checked: boolean,
    onChange: (on: boolean) => void,
    hint?: string,
  ) => (
    <label
      key={label}
      style={{
        display: "flex", justifyContent: "space-between", gap: 16,
        padding: "12px 0", borderBottom: "1px solid rgba(127,127,127,.25)",
      }}
    >
      <span>
        <strong style={{ display: "block" }}>{label}</strong>
        {hint && <small style={{ color: b.muted }}>{hint}</small>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 24, height: 24, accentColor: b.accent }}
      />
    </label>
  );

  return (
    <div>
      <section aria-label="Notification settings">
        {toggle("Approval popups", prefs.approvalPopups,
          (on) => void update({ action: "prefs", prefs: { approvalPopups: on } }),
          "Specific agent actions pop up with Allow/Deny. Never auto-allowed.")}
        {toggle("Regular notification popups", prefs.popups,
          (on) => void update({ action: "prefs", prefs: { popups: on } }),
          "Feed, content, billing and system toasts in-app.")}
        {toggle("Browser alerts", prefs.browserAlerts,
          (on) => void toggleBrowserAlerts(on),
          "Browser Notification alerts while this site is open.")}
        {toggle("Web Push (this device)", prefs.push,
          (on) => void togglePush(on),
          state.pushConfigured
            ? `${state.pushSubscriptions} device subscription(s) saved.`
            : "Needs VAPID keys in deployment env before it can turn on.")}
        <h2 style={{ marginTop: 24 }}>Categories</h2>
        {(Object.keys(CATEGORY_LABELS) as NotificationCategory[]).map((cat) =>
          toggle(CATEGORY_LABELS[cat], prefs.categories[cat], (on) =>
            void update({
              action: "prefs",
              prefs: { categories: { ...prefs.categories, [cat]: on } },
            }),
          ),
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void update({ action: "test" }, "Test sent — a regular toast plus an approval card should pop up.")}
            style={{
              minHeight: 44, padding: "0 18px", border: 0, borderRadius: b.radius,
              background: b.accent, color: b.onAccent, fontWeight: 700,
            }}
          >
            Send test notifications
          </button>
          <button
            type="button"
            onClick={() => void update({ action: "mark-all-read" })}
            style={{
              minHeight: 44, padding: "0 18px", borderRadius: b.radius,
              background: "transparent", color: "inherit",
              border: `1px solid ${b.muted}88`,
            }}
          >
            Mark all read
          </button>
        </div>
        {note && <p role="status" style={{ color: b.accent }}>{note}</p>}
        <p style={{ color: b.muted, fontSize: 13 }}>
          Storage: {state.storage}. Approval cards expire after 30 minutes.
        </p>
      </section>

      <section aria-label="Inbox" style={{ marginTop: 28 }}>
        <h2>
          Inbox{" "}
          <small style={{ color: b.muted }}>
            {state.unread} unread · {state.pendingApprovals} awaiting approval
          </small>
        </h2>
        {state.items.length === 0 && <p style={{ color: b.muted }}>No notifications yet.</p>}
        {state.items.map((n) => (
          <article
            key={n.id}
            style={{
              border: `1px solid ${n.approval?.status === "pending" ? b.accent : "rgba(127,127,127,.35)"}`,
              borderRadius: b.radius, padding: 14, marginBottom: 10,
              opacity: n.readAt && n.approval?.status !== "pending" ? 0.75 : 1,
            }}
          >
            <strong>{n.title}</strong>
            <p style={{ margin: "4px 0", color: b.muted }}>{n.body}</p>
            <small style={{ color: b.muted }}>
              {CATEGORY_LABELS[n.category]} · {new Date(n.createdAt).toLocaleString()}
              {n.approval ? ` · ${n.approval.status}` : ""}
            </small>
            {n.approval && (
              <>
                <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12 }}>
                  {n.approval.target}
                  {"\n"}
                  {JSON.stringify(n.approval.args, null, 2)}
                </pre>
                {n.approval.result && <p style={{ fontSize: 13 }}>{n.approval.result}</p>}
                {n.approval.status === "pending" && (
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => void update({ action: "decide", id: n.id, decision: "allow" })}
                      style={{
                        flex: 1, minHeight: 44, border: 0, borderRadius: b.radius,
                        background: b.accent, color: b.onAccent, fontWeight: 700,
                      }}
                    >
                      Allow
                    </button>
                    <button
                      type="button"
                      onClick={() => void update({ action: "decide", id: n.id, decision: "deny" })}
                      style={{
                        flex: 1, minHeight: 44, borderRadius: b.radius,
                        background: "transparent", color: "inherit",
                        border: `1px solid ${b.muted}88`,
                      }}
                    >
                      Deny
                    </button>
                  </div>
                )}
              </>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
