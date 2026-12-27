import type { CSSProperties } from "react";
import SavedSitesPanel from "@/lib/SavedSitesPanel";

export const dynamic = "force-dynamic";

/**
 * Human-readable docs for the public MCP connector.
 * Brand follows NEXT_PUBLIC_SITE_NAME, same rule as src/lib/branding.ts.
 */

const envName = process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "Anthony Uncensored";
const isFreechat = envName.toLowerCase().startsWith("freechat");
const siteName = isFreechat ? "FreeChat Uncensored" : envName;
const shortName = isFreechat ? "FreeChat" : "Anthony";
const askTool = isFreechat ? "ask_freechat" : "ask_anthony";
const origin = isFreechat
  ? "https://freechatuncensored.com"
  : "https://anthonyuncensored.com";

export const metadata = {
  title: `${siteName} MCP Connector — Docs`,
  description:
    `Full-scope MCP connector for ${siteName}: public read tools plus ` +
    "Allow/Deny write tools (task/message/share/browser/code/deploy/" +
    "connector action), never Ask except money/credit. Signed-in " +
    "non-money Allow, unauthenticated Deny, secrets Deny human-only.",
};

const TOOLS: { name: string; summary: string; args: string }[] = [
  {
    name: askTool,
    summary: `Ask the ${siteName} assistant a question. Own-host model only (gen-x 9B exact, no fallback), normal safety limits. 10/min per IP.`,
    args: "message (required, ≤4000 chars), context (optional, ≤2000 chars)",
  },
  {
    name: "list_models",
    summary: "Chat models currently advertised by the site (id, label, status).",
    args: "none",
  },
  {
    name: "app_info",
    summary: "Website, privacy/terms, honest pricing, support, connector URLs.",
    args: "none",
  },
  {
    name: "date_calculate",
    summary: "Exact UTC date math: diff_days, add_days, add_business_days, deadline.",
    args: "operation, start (YYYY-MM-DD), end?, days?",
  },
  {
    name: "willow_quote_scope",
    summary:
      "Scope a Willow Rain Company job (cleaning, hauling, handyman, painting, remodeling). Checklist + info needed; no price is quoted — Anthony confirms the final price.",
    args: "service, details, size?, location?",
  },
  {
    name: "image_prompt_helper",
    summary: "Draft a structured image-generation prompt. Text only — it does not generate an image.",
    args: "idea, style?, aspect?",
  },
  {
    name: "propose_task / propose_message / propose_share",
    summary:
      "WRITE (Allow/Deny; money Ask): task, message, or share. Signed-in owner non-money = Allow (executes in one call if a backend is seated, else backend_not_seated, executed:false); unauthenticated = Deny (executed:false, nothing stored); money/credit only = Ask (pending owner approval); secrets = Deny human-only.",
    args: "title, summary?, tool fields (body/resourceRef/…), confirm:true (required body gate)",
  },
  {
    name: "propose_browser_action / propose_code_change / propose_deploy",
    summary:
      "WRITE (Allow/Deny; money Ask): browser action, code change, or deployment. Same model: signed-in non-money Allow (backend_not_seated honestly when no backend/credential is seated), unauthenticated Deny, checkout/paid-plan money steps Ask.",
    args: "title, summary?, action/instructions/project…, confirm:true",
  },
  {
    name: "propose_connector_action",
    summary:
      "WRITE (Allow/Deny; money Ask): any connected API/connector action. Connected APIs request full official read+write OAuth scopes at connect time (provider app enablement/review may be required); a granted scope never turns money Ask or secret Deny into Allow.",
    args: "title, connector, operation, details?, confirm:true",
  },
  {
    name: "approval_status",
    summary:
      "Your own money/credit Ask proposals, pending/approved/denied (signed-in owner only; unauthenticated callers get Deny and no data). Non-money writes never Ask.",
    args: "none",
  },
  {
    name: "public_url_summary",
    summary:
      "Fetch a public web page and return its title + text excerpt. Private/localhost addresses blocked. 10/min per IP.",
    args: "url",
  },
];

const page: CSSProperties = {
  maxWidth: 860,
  margin: "0 auto",
  padding: "40px 20px 64px",
  fontFamily:
    "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  lineHeight: 1.6,
};
const code: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fontSize: "0.92em",
  background: "rgba(127,127,127,0.15)",
  padding: "1px 6px",
  borderRadius: 6,
  wordBreak: "break-all",
};
const pre: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fontSize: 13,
  background: "rgba(127,127,127,0.12)",
  padding: 16,
  borderRadius: 10,
  overflowX: "auto",
  whiteSpace: "pre",
};
const card: CSSProperties = {
  border: "1px solid rgba(127,127,127,0.35)",
  borderRadius: 12,
  padding: "14px 18px",
  margin: "12px 0",
};

export default function ConnectorDocsPage() {
  const endpoint = `${origin}/api/connector/mcp`;
  const example = [
    `curl -X POST ${endpoint} \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"${askTool}","arguments":{"message":"Hello!"}}}'`,
  ].join("\n");

  return (
    <main style={page}>
      <h1>{siteName} MCP Connector</h1>
      <p>
        A full-scope <strong>Model Context Protocol</strong> connector for{" "}
        {siteName}. Stateless Streamable HTTP (JSON-RPC 2.0 over POST).
        Read tools are public with no auth. Write tools are{" "}
        <strong>Allow/Deny only, never Ask — except money/credit</strong>:
        signed-in owner non-money = Allow (executes autonomously in one
        call if a backend/credential is seated, otherwise{" "}
        <span style={code}>backend_not_seated</span> with{" "}
        <span style={code}>executed:false</span>); unauthenticated
        non-money = Deny (<span style={code}>permission:deny</span>,
        nothing stored); money/credit only (payments, charges, refunds,
        purchases, subscriptions, checkout, trading, billing, credit) =
        Ask, a pending proposal the owner approves or denies in-app;
        secrets/passwords/OTP/seed phrases/biometrics = Deny, human-only.
        Body gate: <span style={code}>confirm:true</span> is required for
        Allow execution. The Muse connector is review-pending
        (submitted Dec 24, 2026, not approved/connected).
      </p>
      <p>
        OAuth scopes: connected third-party APIs request the full official
        read+write scopes each provider publishes at connect time (not
        read-only), where applicable; workspace-grant providers (Notion,
        Box, Calendly, Zoom) use the owner&apos;s workspace grant instead
        of scope strings. Provider app enablement or review/verification
        may still be required before consent succeeds. A granted scope
        never turns money Ask or secret Deny into Allow.
      </p>

      <h2>Endpoint</h2>
      <p>
        <span style={code}>{endpoint}</span>
      </p>
      <ul>
        <li>
          Docs JSON: <span style={code}>{origin}/api/connector/docs</span>
        </li>
        <li>
          OpenAPI: <span style={code}>{origin}/openapi.json</span>
        </li>
        <li>
          Discovery: <span style={code}>{origin}/.well-known/mcp.json</span>
        </li>
        <li>
          Protocol versions: <span style={code}>2025-06-18</span>,{" "}
          <span style={code}>2025-03-26</span>,{" "}
          <span style={code}>2024-11-05</span>
        </li>
        <li>Methods: initialize, ping, tools/list, tools/call</li>
        <li>
          Rate limits per IP: {askTool} and public_url_summary 10/min,
          write tools 20/min, other tools 60/min
        </li>
      </ul>

      <h2>Tools</h2>
      {TOOLS.map((tool) => (
        <div key={tool.name} style={card}>
          <strong>
            <span style={code}>{tool.name}</span>
          </strong>
          <p style={{ margin: "6px 0" }}>{tool.summary}</p>
          <p style={{ margin: 0, opacity: 0.8 }}>Arguments: {tool.args}</p>
        </div>
      ))}

      <h2>Try it</h2>
      <pre style={pre}>{example}</pre>
      <p>
        In an MCP client, add a Streamable HTTP server with the endpoint URL
        above — no API key or login needed for read tools. Non-money
        writes need a signed-in owner session (Allow) and return Deny
        without one; money/credit returns Ask (pending owner approval).
      </p>

      <h2>Pricing, honestly</h2>
      <p>
        This connector is free. In the {shortName} web app, the free tier is
        10 chats + 5 images per day with no card upfront; Pro is $15/month
        for unlimited use, subscribed via the website.
      </p>

      <h2>Saved Sites</h2>
      <SavedSitesPanel />

      <h2>Support</h2>
      <p>
        <a href="mailto:willow.rain.llc@gmail.com">willow.rain.llc@gmail.com</a>
        {" · "}
        <a href={origin}>{origin}</a>
        {" · "}
        <a href={`${origin}/privacy`}>Privacy</a>
        {" · "}
        <a href={`${origin}/terms`}>Terms</a>
      </p>
    </main>
  );
}
