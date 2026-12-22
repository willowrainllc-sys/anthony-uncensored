import type { Metadata } from "next";
import { SITE } from "@/lib/branding";
import { NotificationSettings } from "@/components/notifications";

export const metadata: Metadata = {
  title: `Notifications · ${SITE.name}`,
  description: `Approval cards and regular notifications for ${SITE.name}: agent actions, feed, content, billing and system updates.`,
};

export default function NotificationsPage() {
  return (
    <main
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "max(1.5rem, env(safe-area-inset-top)) 1rem 3rem",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <p><a href="/">← Back to {SITE.shortName}</a></p>
      <h1>{SITE.name} Notifications</h1>
      <p>
        Specific agent actions wait for your Allow/Deny card with the exact
        arguments shown — never auto-allowed. Regular updates (feed, content,
        billing, system) toast in-app and land here in your inbox.
      </p>
      <NotificationSettings />
    </main>
  );
}
