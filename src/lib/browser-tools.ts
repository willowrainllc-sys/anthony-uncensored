import "server-only";
import { assertPublicHttpUrl, type McpTool } from "./mcp-core";
import { snapshotHtml, type PageSnapshot } from "./page-snapshot";

export { snapshotHtml, type PageSnapshot } from "./page-snapshot";

/**
 * Built-in browser tools (Playwright-style names, agent-first).
 *
 * Why this exists: @playwright/mcp is a local stdio server — a Vercel
 * function cannot spawn it, so a stdio catalogue row is a dead toggle.
 * These tools run server-side with fetch + HTML parsing so flipping
 * Playwright on gives the agent browser_navigate / browser_snapshot /
 * browser_click / browser_type with zero setup, zero keys.
 *
 * Routing (mcp-server.ts): a hosted Playwright MCP endpoint saved in
 * Settings overrides this; with PLAYWRIGHT_BRIDGE=extension and a paired
 * Remote extension online, tools run in the user's real Chrome instead.
 *
 * Honest limits: no JavaScript execution, no real screenshot, no
 * logged-in session. JS-heavy / logged-in pages need the extension or a
 * hosted endpoint.
 *
 * Approval: navigate/snapshot are read-only. Click and type are writes
 * (a link can log out, delete, or confirm) and need approval, same as
 * Playwright's own click/type in Muse.
 */

export const BROWSER_TOOLS: McpTool[] = [
  {
    name: "browser_navigate",
    description: "Open a URL and return title, readable text, links and forms (snapshot).",
    readOnly: true,
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  },
  {
    name: "browser_snapshot",
    description: "Snapshot a URL: title, text, numbered links and form fields the agent can act on.",
    readOnly: true,
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  },
  {
    name: "browser_click",
    description: "Follow a link on a page by link text or index (from browser_snapshot). Write — needs approval.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: { url: { type: "string" }, text: { type: "string" }, index: { type: "number" } },
      required: ["url"],
    },
  },
  {
    name: "browser_type",
    description: "Fill a GET form field on a page and submit it (search boxes etc.). Write — needs approval.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string" }, field: { type: "string" },
        text: { type: "string" }, formIndex: { type: "number" },
      },
      required: ["url", "text"],
    },
  },
];

const MAX_BYTES = 1_500_000;

async function readCapped(res: Response): Promise<string> {
  // Stream with a hard cap — arrayBuffer() first would happily buffer a
  // multi-GB body into function memory before any slice.
  if (!res.body) return (await res.text()).slice(0, MAX_BYTES);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      chunks.push(value.slice(0, value.byteLength - (total - MAX_BYTES)));
      await reader.cancel().catch(() => null);
      break;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) { buf.set(c, offset); offset += c.byteLength; }
  return new TextDecoder().decode(buf);
}

async function fetchPage(raw: string): Promise<{ finalUrl: string; status: number; html: string }> {
  let url = assertPublicHttpUrl(raw);
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: { "User-Agent": "AnthonyFreeChat-Browser/1.0 (+agent tools)", Accept: "text/html,*/*" },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      // Re-validate each hop so a public page cannot bounce us private.
      url = assertPublicHttpUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (type && !/text\/|application\/(xhtml|json|xml)/i.test(type)) {
      throw new Error(`That URL returned ${type.split(";")[0]}, not a web page the built-in browser can read.`);
    }
    return { finalUrl: url.toString(), status: res.status, html: await readCapped(res) };
  }
  throw new Error("Too many redirects.");
}

async function snap(raw: string): Promise<PageSnapshot> {
  const page = await fetchPage(raw);
  return snapshotHtml(page.finalUrl, page.status, page.html);
}

export async function callBrowserTool(
  tool: string, args: Record<string, unknown>,
): Promise<unknown> {
  const url = String(args.url ?? "").trim();
  if (!url) throw new Error("Missing required parameter: url.");
  switch (tool) {
    case "browser_navigate":
    case "browser_snapshot":
      return { via: "builtin-browser", ...(await snap(url)) };
    case "browser_click": {
      const page = await snap(url);
      const text = String(args.text ?? "").trim().toLowerCase();
      const link = typeof args.index === "number"
        ? page.links[args.index]
        : page.links.find((l) => text && l.text.toLowerCase().includes(text));
      if (!link) {
        throw new Error(`No matching link. Available: ${page.links.slice(0, 15).map((l) => `[${l.index}] ${l.text}`).join(", ")}`);
      }
      return { via: "builtin-browser", clicked: link, ...(await snap(link.href)) };
    }
    case "browser_type": {
      const page = await snap(url);
      const form = page.forms[typeof args.formIndex === "number" ? args.formIndex : 0];
      if (!form) throw new Error("No form found on that page.");
      if (form.method !== "get") throw new Error("Only GET forms (search boxes) are submitted by the built-in browser; POST forms need the Remote extension.");
      const field = String(args.field ?? form.fields[0] ?? "").trim();
      // Only fields the form actually declares — no smuggling extra params.
      if (!field || !form.fields.includes(field)) {
        throw new Error(`Field "${field}" is not on that form. Fields: ${form.fields.join(", ") || "(none)"}`);
      }
      const target = assertPublicHttpUrl(form.action);
      target.searchParams.set(field, String(args.text ?? ""));
      return { via: "builtin-browser", submitted: { field, action: target.toString() }, ...(await snap(target.toString())) };
    }
    default:
      throw new Error(`Unknown browser tool "${tool}". Available: ${BROWSER_TOOLS.map((t) => t.name).join(", ")}`);
  }
}
