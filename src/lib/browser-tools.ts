import "server-only";

/**
 * Built-in browser tools (Playwright-style names, agent-first).
 *
 * Why this exists: @playwright/mcp is a local stdio server — a Vercel
 * function cannot spawn it, so the old catalogue row (transport stdio,
 * url null, defaultEnabled true) was a dead toggle: Test/chat always
 * threw "set a reachable endpoint". These tools run server-side with
 * fetch + HTML parsing so flipping Playwright on actually gives the
 * agent browser_navigate / browser_snapshot / browser_click /
 * browser_type tools with zero setup, zero keys, zero codes.
 *
 * Honest limits: no JavaScript execution, no real screenshot, no
 * logged-in session. JS-heavy / logged-in pages go through the Remote
 * browser extension (real Chrome) or a user-configured hosted
 * Playwright MCP endpoint in Settings, which overrides this built-in.
 */

export interface BrowserToolDef {
  name: string;
  description: string;
  readOnly: boolean;
  inputSchema: unknown;
}

export const BROWSER_TOOLS: BrowserToolDef[] = [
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
    description: "Follow a link on a page by link text or index (from browser_snapshot).",
    readOnly: true,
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

function assertPublicHttpUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http(s) URLs can be opened.");
  }
  const host = url.hostname.toLowerCase();
  // SSRF guard: never fetch loopback / link-local / private / metadata hosts.
  if (
    host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") ||
    /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host) ||
    host === "::1" || host === "0.0.0.0"
  ) {
    throw new Error("That host is private/local and cannot be opened by the built-in browser.");
  }
  return url;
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
      url = assertPublicHttpUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    const buf = await res.arrayBuffer();
    const html = new TextDecoder().decode(buf.slice(0, MAX_BYTES));
    return { finalUrl: url.toString(), status: res.status, html };
  }
  throw new Error("Too many redirects.");
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const stripTags = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export interface PageSnapshot {
  url: string; status: number; title: string; text: string;
  links: { index: number; text: string; href: string }[];
  forms: { index: number; action: string; method: string; fields: string[] }[];
}

export function snapshotHtml(finalUrl: string, status: number, html: string): PageSnapshot {
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const links: PageSnapshot["links"] = [];
  for (const m of body.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const href = new URL(decode(m[1]), finalUrl);
      if (href.protocol !== "https:" && href.protocol !== "http:") continue;
      links.push({ index: links.length, text: stripTags(m[2]).slice(0, 120), href: href.toString() });
      if (links.length >= 60) break;
    } catch { /* skip bad href */ }
  }
  const forms: PageSnapshot["forms"] = [];
  for (const m of body.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const attrs = m[1];
    const action = attrs.match(/action\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    const method = (attrs.match(/method\s*=\s*["']([^"']*)["']/i)?.[1] ?? "get").toLowerCase();
    const fields = [...m[2].matchAll(/<(?:input|textarea|select)\b[^>]*name\s*=\s*["']([^"']+)["']/gi)].map((f) => f[1]);
    let actionUrl = finalUrl;
    try { actionUrl = new URL(decode(action) || finalUrl, finalUrl).toString(); } catch { /* keep */ }
    forms.push({ index: forms.length, action: actionUrl, method, fields });
    if (forms.length >= 10) break;
  }
  return { url: finalUrl, status, title, text: stripTags(body).slice(0, 6000), links, forms };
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
      return snap(url);
    case "browser_click": {
      const page = await snap(url);
      const text = String(args.text ?? "").trim().toLowerCase();
      const link = typeof args.index === "number"
        ? page.links[args.index]
        : page.links.find((l) => l.text.toLowerCase().includes(text) && text);
      if (!link) {
        throw new Error(`No matching link. Available: ${page.links.slice(0, 15).map((l) => `[${l.index}] ${l.text}`).join(", ")}`);
      }
      return { clicked: link, ...(await snap(link.href)) };
    }
    case "browser_type": {
      const page = await snap(url);
      const form = page.forms[typeof args.formIndex === "number" ? args.formIndex : 0];
      if (!form) throw new Error("No form found on that page.");
      if (form.method !== "get") throw new Error("Only GET forms (search boxes) are submitted by the built-in browser; POST forms need the Remote extension.");
      const field = String(args.field ?? form.fields[0] ?? "").trim();
      if (!field) throw new Error(`Form has no named field. Fields: ${form.fields.join(", ")}`);
      const target = new URL(form.action);
      target.searchParams.set(field, String(args.text ?? ""));
      return { submitted: { field, action: target.toString() }, ...(await snap(target.toString())) };
    }
    default:
      throw new Error(`Unknown browser tool "${tool}". Available: ${BROWSER_TOOLS.map((t) => t.name).join(", ")}`);
  }
}
