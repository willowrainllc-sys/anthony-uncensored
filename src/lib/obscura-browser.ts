import "server-only";
import { assertPublicHttpUrl, McpHttpClient, type McpTool } from "./mcp-core";
import { BROWSER_TOOLS } from "./browser-tools";

/**
 * Obscura AI browser (stripped, team automation).
 *
 * Obscura is a Rust headless browser for agents (CDP + MCP). It cannot
 * run inside a Vercel function (native binary, long-lived page), so the
 * apps talk to a hosted Obscura MCP endpoint the team runs on its own
 * tower/VM:
 *
 *   obscura --obey-robots --user-agent "<App>-Obscura/1.0" \
 *     mcp --http --slim --host 127.0.0.1 --port 8080
 *
 * behind an authenticated https gateway/tunnel. Set per app:
 *   OBSCURA_MCP_URL=https://<gateway>/mcp
 *   OBSCURA_MCP_TOKEN=<bearer the gateway checks>
 *
 * Authorized/public only: NO --stealth, no identity/proxy rotation, no
 * bot-protection evasion. Targets are re-checked as public http(s) here
 * before Obscura ever sees them, and the server runs --obey-robots.
 * Logged-in / real-Chrome work stays on the paired Remote extension;
 * this engine is the shared JS-rendering browser for public pages.
 *
 * One Obscura process holds ONE page, so calls are serialized in this
 * instance; run one Obscura per agent/app (or a queueing gateway) so
 * team members never share a page. See docs/obscura-ai-browser.md.
 */

export function obscuraConfigured(): boolean {
  return Boolean(process.env.OBSCURA_MCP_URL?.trim());
}

export const OBSCURA_TOOLS: McpTool[] = [
  ...BROWSER_TOOLS,
  {
    name: "browser_screenshot",
    description: "Screenshot the rendered page (Obscura AI browser).",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
    },
  },
];

interface ExtractedPage {
  url: string;
  title: string;
  text: string;
  links: { index: number; text: string; href: string }[];
}

// Fixed extraction script — never agent-supplied JS. browser_evaluate
// is not exposed as a tool; only this read-only shape runs.
const EXTRACT =
  "JSON.stringify({url:location.href,title:document.title," +
  "text:(document.body?document.body.innerText:'').slice(0,6000)," +
  "links:[...document.querySelectorAll('a[href]')].slice(0,80)" +
  ".map((a,i)=>({index:i,text:(a.innerText||a.textContent||'').trim().slice(0,120),href:a.href}))" +
  ".filter(l=>/^https?:/.test(l.href))})";

type Content = { type?: string; text?: string; data?: string; mimeType?: string };

function textOf(result: unknown): string {
  const content = (result as { content?: Content[] })?.content ?? [];
  return content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
}

function imageOf(result: unknown): string | null {
  const content = (result as { content?: Content[] })?.content ?? [];
  const img = content.find((c) => c.type === "image" && c.data);
  if (!img?.data || img.data.length > 600_000) return null;
  return `data:${img.mimeType ?? "image/png"};base64,${img.data}`;
}

// Serialize: one Obscura process = one page. Queue instead of racing.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => null);
  return run;
}

export interface ObscuraEndpoint { url: string; token?: string | null }

async function withObscura<T>(
  endpoint: ObscuraEndpoint | undefined,
  fn: (client: McpHttpClient) => Promise<T>,
): Promise<T> {
  const url = endpoint?.url?.trim() || process.env.OBSCURA_MCP_URL?.trim();
  if (!url) throw new Error("Obscura AI browser is not configured (MCP panel endpoint or OBSCURA_MCP_URL).");
  // McpHttpClient enforces public https + redirect re-validation (SSRF).
  const client = new McpHttpClient({
    url,
    apiKey: endpoint?.token?.trim() || process.env.OBSCURA_MCP_TOKEN?.trim() || null,
    label: "Obscura AI browser",
    timeoutMs: 45_000,
  });
  await client.initialize();
  return fn(client);
}

async function extract(client: McpHttpClient): Promise<ExtractedPage> {
  const raw = textOf(await client.callTool("browser_evaluate", { expression: EXTRACT }));
  const page = JSON.parse(raw) as ExtractedPage;
  // A page may redirect somewhere private; never report/act on that.
  assertPublicHttpUrl(page.url);
  return page;
}

async function openAndExtract(
  client: McpHttpClient,
  rawUrl: string,
  screenshot: boolean,
) {
  const url = assertPublicHttpUrl(rawUrl).toString();
  const nav = textOf(await client.callTool("browser_navigate", { url }));
  if (/error|failed|blocked/i.test(nav) && !/navigated/i.test(nav)) {
    throw new Error(`Obscura could not open that page: ${nav.slice(0, 200)}`);
  }
  const page = await extract(client);
  let shot: string | null = null;
  if (screenshot) {
    shot = imageOf(await client.callTool("browser_screenshot", {}).catch(() => null));
  }
  return {
    via: "obscura" as const,
    status: 200,
    url: page.url,
    title: page.title,
    text: page.text,
    links: page.links,
    forms: [] as never[],
    ...(shot ? { screenshot: shot } : {}),
  };
}

export async function callObscuraTool(
  tool: string,
  args: Record<string, unknown>,
  endpoint?: ObscuraEndpoint,
): Promise<unknown> {
  const url = String(args.url ?? "").trim();
  if (!url) throw new Error("Missing required parameter: url.");
  assertPublicHttpUrl(url);
  return serialized(() =>
    withObscura(endpoint, async (client) => {
      switch (tool) {
        case "browser_navigate":
        case "browser_snapshot":
          return openAndExtract(client, url, true);
        case "browser_screenshot": {
          const page = await openAndExtract(client, url, true);
          if (!page.screenshot) throw new Error("Obscura returned no screenshot.");
          return page;
        }
        case "browser_click": {
          const before = await openAndExtract(client, url, false);
          const text = String(args.text ?? "").trim().toLowerCase();
          const link =
            typeof args.index === "number"
              ? before.links[args.index]
              : before.links.find((l) => l.text.trim().toLowerCase() === text) ??
                before.links.find((l) => text && l.text.toLowerCase().includes(text));
          if (!link) {
            throw new Error(
              `No matching link. Available: ${before.links.slice(0, 15).map((l) => `[${l.index}] ${l.text}`).join(", ")}`,
            );
          }
          assertPublicHttpUrl(link.href);
          // Real DOM click in the rendered page (fixed script, index only).
          await client.callTool("browser_evaluate", {
            expression: `document.querySelectorAll('a[href]')[${link.index}]?.click()`,
          });
          await new Promise((r) => setTimeout(r, 800));
          const after = await extract(client).catch(() => null);
          if (!after || after.url === before.url) {
            return { ...(await openAndExtract(client, link.href, true)), clicked: link };
          }
          const shot = imageOf(
            await client.callTool("browser_screenshot", {}).catch(() => null),
          );
          return {
            via: "obscura" as const, status: 200, clicked: link,
            url: after.url, title: after.title, text: after.text,
            links: after.links, forms: [] as never[],
            ...(shot ? { screenshot: shot } : {}),
          };
        }
        case "browser_type": {
          const field = String(args.field ?? "").trim();
          if (/pass|secret|token|card|cvv|ssn/i.test(field)) {
            throw new Error("The AI browser never fills credential/payment fields. Use Remote (your real Chrome) for signed-in work.");
          }
          await openAndExtract(client, url, false);
          const selector = field
            ? `input[name="${field.replace(/"/g, "")}"], textarea[name="${field.replace(/"/g, "")}"]`
            : 'input[type="search"], input[type="text"], input:not([type])';
          await client.callTool("browser_fill", {
            selector,
            value: String(args.text ?? ""),
          });
          await client.callTool("browser_evaluate", {
            expression:
              "(()=>{const el=document.querySelector('input[type=\"search\"],input[type=\"text\"],input:not([type]),textarea');const f=el&&el.form;if(f){f.requestSubmit?f.requestSubmit():f.submit();}return location.href})()",
          });
          await new Promise((r) => setTimeout(r, 800));
          const after = await extract(client);
          return {
            via: "obscura" as const, status: 200,
            submitted: { field: field || "(search)", action: after.url },
            url: after.url, title: after.title, text: after.text,
            links: after.links, forms: [] as never[],
          };
        }
        default:
          throw new Error(
            `Unknown browser tool "${tool}". Available: ${OBSCURA_TOOLS.map((t) => t.name).join(", ")}`,
          );
      }
    }),
  );
}
