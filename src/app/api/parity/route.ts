import { NextResponse } from "next/server";
import { SITE } from "@/lib/branding";

/**
 * Public Muse-parity status for this deployment (additive, 2026-12-24).
 * Statuses are honest: "live" = route/endpoint exists, "device-local" =
 * works in the browser only, "blocked" = needs a seated key/database.
 * Live key/database state itself is reported by /api/health.
 */
export const dynamic = "force-dynamic";

const FEATURES = [
  { feature: "chat", status: "live-sign-in", route: "/", api: "/api/chat" },
  { feature: "feed", status: "live-sign-in", route: "/feed", api: "/api/feed" },
  { feature: "ideas", status: "device-local", route: "/workspace", api: null },
  { feature: "goals", status: "device-local", route: "/workspace", api: null },
  { feature: "library-files", status: "device-local", route: "/workspace", api: null },
  { feature: "browser", status: "live-sign-in", route: "/workspace", api: "/api/browser" },
  { feature: "extensions", status: "live", route: "/workspace", api: "/companion/extension/manifest.json" },
  { feature: "connectors-mcp", status: "live", route: "/connectors", api: "/api/connector/mcp" },
  { feature: "connectors-wired", status: "live-sign-in", route: "/connectors", api: "/api/connectors/setup" },
  { feature: "remote", status: "live-sign-in", route: "/remote", api: "/api/remote" },
  { feature: "image", status: "live-sign-in", route: "/image-generator", api: "/api/generate" },
  { feature: "voice-mic", status: "device-local", route: "/workspace", api: null },
  { feature: "memory", status: "device-local", route: "/workspace", api: null },
  { feature: "schedules", status: "device-local", route: "/workspace", api: null },
  { feature: "spaces-artifacts", status: "device-local", route: "/workspace", api: null },
  { feature: "team", status: "device-local-plus-feed", route: "/workspace", api: "/api/agent" },
  { feature: "notifications", status: "live-sign-in", route: "/notifications", api: "/api/notifications" },
  { feature: "payments", status: "live-payment-link", route: "/pricing", api: "/api/billing" },
] as const;

export function GET() {
  return NextResponse.json({
    ok: true,
    marker: "CONNECTORS-WIRED-1",
    brand: SITE.name,
    checkedAt: new Date().toISOString(),
    health: "/api/health",
    note: "device-local features save in the browser until account database sync is seated; see /api/health.",
    features: FEATURES,
  });
}
