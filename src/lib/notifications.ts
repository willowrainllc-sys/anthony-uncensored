/**
 * Notifications — shared types for both brands (Anthony blue/silver,
 * FreeChat black/lime via data-brand CSS variables in the component).
 *
 * Two kinds, Muse-style:
 *  - "approval": a specific agent action waiting on the user's Allow/Deny
 *    card. Never auto-allowed; system approval cards elsewhere still apply.
 *  - "regular": feed/content/billing/system updates, toast + inbox.
 */

export type NotificationKind = "approval" | "regular";
export type NotificationCategory =
  | "agent-approval"
  | "agent-result"
  | "feed"
  | "content"
  | "billing"
  | "system";

export interface ApprovalDetail {
  /** e.g. "Push files to GitHub" / "Slack post message" */
  action: string;
  /** e.g. "GitHub · willowrainllc-sys/anthony-uncensored · master" */
  target: string;
  /** Exact arguments shown on the card before Allow. */
  args: Record<string, unknown>;
  /** How the server runs it after Allow. */
  executor:
    | { type: "connector-tool"; tool: string }
    | { type: "mcp-tool"; server: string; tool: string }
    | { type: "test" }
    | { type: "agent-task"; taskId: string };
  status: "pending" | "allowed" | "denied" | "expired" | "failed";
  result?: string;
  decidedAt?: string;
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string;
  createdAt: string;
  readAt?: string;
  approval?: ApprovalDetail;
}

export interface NotificationPrefs {
  /** In-app popup toasts for regular notifications. */
  popups: boolean;
  /** Approval cards pop up immediately (recommended; inbox still holds them). */
  approvalPopups: boolean;
  /** Browser Notification API alerts while the tab is open/background. */
  browserAlerts: boolean;
  /** Web Push subscription (needs VAPID keys seated in deployment env). */
  push: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  popups: true,
  approvalPopups: true,
  browserAlerts: false,
  push: false,
  categories: {
    "agent-approval": true,
    "agent-result": true,
    feed: true,
    content: true,
    billing: true,
    system: true,
  },
};

export const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  "agent-approval": "Agent approval requests",
  "agent-result": "Agent action results",
  feed: "Feed updates",
  content: "Content & commercials",
  billing: "Billing & subscription",
  system: "System & account",
};
