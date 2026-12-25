import type { CSSProperties } from "react";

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
    "approval-gated write proposals (task/message/share/browser/code/" +
    "deploy/connector action). Writes never execute unauthenticated and " +
    "never without signed-in owner approval in-app (executed:false).",
};

const TOOLS: { name: string; summary: string; args: string }[] = [
  {
    name: askTool,
    summary: `Ask the ${siteName} assistant a question. Free/keyless providers, answering model disclosed, normal safety limits. 10/min per IP.`,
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
      "WRITE (approval-gated): propose a task, a message draft, or a share. Unauthenticated calls return approval-required with executed:false and store nothing; a signed-in owner call creates a pending proposal to approve/deny in-app. Nothing is sent or shared by these tools.",
    args: "title, summary?, tool fields (body/resourceRef/…), confirm:true (required body gate)",
  },
  {
    name: "propose_browser_action / propose_code_change / propose_deploy",
    summary:
      "WRITE (approval-gated): propose a browser action, code change, or deployment. Same gate: no browser opened, no code pushed, nothing deployed by these tools; owner approval in-app first, executed:false until approved.",
    args: "title, summary?, action/instructions/project…, confirm:true",
  },
  {
    name: "propose_connector_action",
    summary:
      "WRITE (approval-gated): propose any connected API/connector action. Connected APIs request full official read+write OAuth scopes at connect time (provider app enablement/review may be required); a granted scope never bypasses owner approval. No connector is called by this tool.",
    args: "title, connector, operation, details?, confirm:true",
  },
  {
    name: "approval_status",
    summary:
      "Your own pending/approved/denied write proposals (signed-in owner only; unauthenticated callers get approval-required and no data).",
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
        <strong>approval-gated proposals only</strong>: unauthenticated
        calls return <span style={code}>approval-required</span> with{" "}
        <span style={code}>executed:false</span> and store nothing; a
        signed-in owner call creates a pending proposal that the owner
        approves or denies in-app — approval is not an MCP tool, so callers
        cannot self-approve. Body gates:{" "}
        <span style={code}>confirm:true</span> is required and
        secret-looking fields are rejected. While the Muse connector is
        review-pending (submitted Dec 24, 2026, not approved/connected),
        even an approved proposal is only recorded, not executed.
      </p>
      <p>
        OAuth scopes: connected third-party APIs request the full official
        read+write scopes each provider publishes at connect time (not
        read-only), where applicable; workspace-grant providers (Notion,
        Box, Calendly, Zoom) use the owner&apos;s workspace grant instead
        of scope strings. Provider app enablement or review/verification
        may still be required before consent succeeds. A granted scope
        never bypasses the approval gate above.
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
          write proposals 20/min, other tools 60/min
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
        above — no API key or login needed for read tools. Write proposals
        additionally need a signed-in owner session plus in-app approval,
        and return approval-required (executed:false) without them.
      </p>

      <h2>Pricing, honestly</h2>
      <p>
        This connector is free. In the {shortName} web app, the free tier is
        10 chats + 5 images per day with no card upfront; Pro is $15/month
        for unlimited use, subscribed via the website.
      </p>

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
