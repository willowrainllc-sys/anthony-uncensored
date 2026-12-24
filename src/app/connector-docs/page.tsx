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
    `Public read-only MCP connector for ${siteName}. No auth, stateless ` +
    "Streamable HTTP, tools for asking questions, model/app info, date " +
    "math, Willow Rain quote scoping, image prompts and public URL summaries.",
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
        A public, read-only <strong>Model Context Protocol</strong> connector
        for {siteName}. Stateless Streamable HTTP (JSON-RPC 2.0 over POST),
        no auth, no session, nothing is written or changed by any tool.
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
          Rate limits per IP: {askTool} and public_url_summary 10/min, other
          tools 60/min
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
        above — no API key or login needed.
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
