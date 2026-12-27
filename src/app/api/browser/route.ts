// Real hosted browser (Chromium in Vercel function), Anthony + FreeChat
// shared repo. BUG-002 fix (2026-12-26): port of ASI-BROWSER-SEC-1.
// Was: unauthenticated POST returned a live frame from ONE shared
// page/driver for all callers, weak SSRF blocklist, submit allowed.
// Now: auth gate FIRST, fail closed — signed-in session (resolveSession,
// same as the MCP route) or server owner key (BROWSER_OWNER_KEY /
// CONNECTORS_OWNER_KEY) = auto-Allow, no popup (BROWSER-AUTO-ALLOW-1,
// site remembered always); unauthenticated = 401 permission:'deny',
// executed:false, NO frame, no session, no driver flip. Per-identity
// isolated browser context + page + driver, CORS allowlist (no *),
// SSRF private/metadata/DNS-rebinding blocks + request interception +
// robots.txt, rate limits, spend = Ask, password/OTP/secret fields and
// submit clicks = Deny human-only. GET = 405 POST-only.
import {
  assertPublicDns,
  assertRobots,
  classify,
  corsOrigin,
  isPrivateHost,
  normalizeAction,
  ownerKeyOk,
  rateOk,
  rememberSite,
  safeUrl,
} from "../../../lib/browser-guard";
import { resolveSession } from "../../../lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

let browser: any = null;
const sessions = new Map<string, any>(); // identity -> {context,page,driver,last}
const MAX_SESSIONS = 4;
const IDLE_MS = 10 * 60 * 1000;

async function getBrowser() {
  if (browser && browser.isConnected()) return browser;
  const chromium = (await import("@sparticuz/chromium")).default as any;
  const puppeteer = (await import("puppeteer-core")).default as any;
  chromium.setGraphicsMode = false;
  browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
  });
  sessions.clear();
  return browser;
}

async function getSession(id: string) {
  const now = Date.now();
  for (const [k, s] of sessions) {
    if (now - s.last > IDLE_MS || s.page.isClosed()) {
      try { await s.context.close(); } catch {}
      sessions.delete(k);
    }
  }
  let s = sessions.get(id);
  if (s && !s.page.isClosed()) {
    s.last = now;
    return s;
  }
  const b = await getBrowser();
  while (sessions.size >= MAX_SESSIONS) {
    // evict oldest, never share another caller's page/context
    const [k, old] = sessions.entries().next().value;
    try { await old.context.close(); } catch {}
    sessions.delete(k);
  }
  const context = await b.createBrowserContext(); // isolated cookies/storage
  const page = await context.newPage();
  await page.setUserAgent(
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36 AnthonyBrowser",
  );
  await page.setRequestInterception(true);
  page.on("request", (r: any) => {
    try {
      const u = new URL(r.url());
      if (!/^https?:$/.test(u.protocol) && u.protocol !== "data:" && u.protocol !== "blob:")
        return r.abort();
      if (/^https?:$/.test(u.protocol) && isPrivateHost(u.hostname)) return r.abort();
      return r.continue();
    } catch {
      return r.abort();
    }
  });
  s = { context, page, driver: "agent", last: now };
  sessions.set(id, s);
  return s;
}

async function gotoChecked(page: any, raw: unknown) {
  const url = safeUrl(raw);
  await assertPublicDns(url);
  await assertRobots(url);
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 800));
  const final = new URL(page.url()); // redirect-to-private recheck
  if (/^https?:$/.test(final.protocol) && isPrivateHost(final.hostname)) {
    await page.goto("about:blank").catch(() => {});
    throw new Error("private hosts blocked (redirect)");
  }
}

async function snap(s: any) {
  const base64 = Buffer.from(await s.page.screenshot({ type: "png" })).toString("base64");
  const text = await s.page.evaluate(
    () => document.body?.innerText?.slice(0, 4000) || "",
  );
  return { url: s.page.url(), title: await s.page.title(), base64, text, driver: s.driver };
}

function headers(req: Request): Record<string, string> {
  const h: Record<string, string> = { "Cache-Control": "no-store", Vary: "Origin" };
  const origin = corsOrigin(req);
  if (origin) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Credentials"] = "true";
    h["Access-Control-Allow-Headers"] =
      "content-type,authorization,x-owner-key,x-browser-owner-key";
    h["Access-Control-Allow-Methods"] = "POST,OPTIONS";
  }
  return h;
}
const json = (req: Request, code: number, body: Record<string, unknown>) =>
  Response.json(body, { status: code, headers: headers(req) });
const deny = (req: Request, code: number, error: string) =>
  json(req, code, { ok: false, executed: false, permission: "deny", status: "denied", error });

/** Signed-in identity or null. Session lookup failure = unauthenticated (fail closed). */
async function identity(req: Request): Promise<string | null> {
  if (ownerKeyOk(req)) return "owner";
  try {
    const session = await resolveSession(req.headers);
    return session?.ownerKey ? String(session.ownerKey).slice(0, 128) : null;
  } catch {
    return null;
  }
}

export async function OPTIONS(req: Request): Promise<Response> {
  if (corsOrigin(req) || !req.headers.get("origin"))
    return new Response(null, { status: 204, headers: headers(req) });
  return deny(req, 403, "origin not allowed");
}

export async function GET(req: Request): Promise<Response> {
  return deny(req, 405, "POST only");
}

export async function POST(req: Request): Promise<Response> {
  // Auth gate FIRST — no frame, no driver flip, no session for strangers.
  const id = await identity(req);
  if (!id)
    return deny(
      req,
      401,
      "Sign in first. Hosted browser is auto-Allow for signed-in users, Deny unauthenticated.",
    );
  const ip =
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (!rateOk("id:" + id + ":" + ip, 30, 60000) || !rateOk("global", 120, 60000))
    return json(req, 429, {
      ok: false,
      executed: false,
      permission: "deny",
      status: "rate_limited",
      error: "Too many browser actions — wait a minute.",
    });
  try {
    const body: any = await req.json().catch(() => ({}));
    const name = normalizeAction(body.name || body.tool || body.action || "snapshot");
    const args = body.args || body;
    const cls = classify(name, args);
    if (cls === "ask")
      return json(req, 200, {
        ok: false,
        executed: false,
        permission: "ask",
        status: "approval_required",
        error:
          "Money/credit spend action — Ask Anthony first. Reading the page is auto-Allow; nothing was charged/executed.",
      });
    if (cls === "deny-secret")
      return deny(req, 403, "Password/OTP/secret fields are human-only — Deny, never typed by the agent.");

    const s = await getSession(id);
    const autoAllow = {
      auto_allow: true,
      approval_required: false,
      site_allowlist: "always",
      site_allowlist_durable: false,
    };
    if (name === "takeover") {
      s.driver = "user";
      return json(req, 200, {
        ok: true, executed: true, permission: "allow", ...autoAllow,
        result: { driver: s.driver, status: "You're driving" },
      });
    }
    if (name === "handback") {
      s.driver = "agent";
      return json(req, 200, {
        ok: true, executed: true, permission: "allow", ...autoAllow,
        result: await snap(s),
      });
    }
    if (s.driver === "user" && !["snapshot", "screenshot"].includes(name))
      return json(req, 200, {
        ok: false, executed: false, permission: "allow", status: "paused",
        error: "paused: you are driving - hand it back",
      });
    const p = s.page;
    if (name === "navigate" || name === "open") {
      await gotoChecked(p, args.url);
    } else if (name === "click") {
      if (args.url) await gotoChecked(p, args.url);
      // Refuse submit clicks (form submission is a write the user confirms).
      const isSubmit = await p
        .evaluate((sel: string, text: string) => {
          let el: any = sel ? document.querySelector(sel) : null;
          if (!el && text)
            el = [...document.querySelectorAll("a,button,input")].find((e: any) =>
              (e.innerText || e.value || "").trim().toLowerCase().includes(text.toLowerCase()),
            );
          if (!el) return false;
          return el.type === "submit" || (el.tagName === "BUTTON" && el.closest("form") && !el.type);
        }, args.selector || "", args.text || "")
        .catch(() => false);
      if (isSubmit)
        return deny(req, 403, "Submit clicks are refused — Deny. Take the wheel to submit yourself.");
      if (args.selector) await p.click(args.selector);
      else if (args.text) {
        const clicked = await p.evaluate((t: string) => {
          const el: any = [...document.querySelectorAll("a,button")].find((e: any) =>
            e.innerText?.trim().toLowerCase().includes(t.toLowerCase()),
          );
          if (el) { el.click(); return true; }
          return false;
        }, args.text);
        if (!clicked) throw new Error("not found: " + args.text);
      }
      await new Promise((r) => setTimeout(r, 1200));
      const final = new URL(p.url());
      if (/^https?:$/.test(final.protocol) && isPrivateHost(final.hostname)) {
        await p.goto("about:blank").catch(() => {});
        throw new Error("private hosts blocked (redirect)");
      }
    } else if (name === "fill") {
      if (args.url) await gotoChecked(p, args.url);
      const type = await p.$eval(args.selector, (el: any) => el.type).catch(() => "");
      if (type === "password")
        return deny(req, 403, "Password fields are human-only — Deny, never typed by the agent.");
      await p.type(args.selector, String(args.value || ""));
      if (args.submit) {
        await p.keyboard.press("Enter");
        await new Promise((r) => setTimeout(r, 1500));
      }
    } else if (name === "scroll") {
      await p.evaluate((y: number) => window.scrollBy(0, y), args.y || 600);
    } else if (!["snapshot", "screenshot", "read", "crawl", "extract"].includes(name)) {
      return deny(req, 400, "unknown browser action: " + name);
    }
    s.last = Date.now();
    const site = rememberSite(id, p.url());
    return json(req, 200, {
      ok: true, executed: true, permission: "allow", ...autoAllow, site,
      result: await snap(s),
    });
  } catch (e: any) {
    return json(req, 200, {
      ok: false, executed: false, permission: "allow", status: "error",
      error: String(e?.message || e).slice(0, 300),
    });
  }
}
