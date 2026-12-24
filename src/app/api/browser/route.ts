// Real hosted browser (Chromium in Vercel function). Remote-Desktop pattern:
// live view screenshot, connected pill, Take the wheel / Hand it back.
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";
let browser: any = null, page: any = null, driver = "agent";
const BLOCK = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/i;
function safeUrl(u: string) { const url = new URL(u); if (!/^https?:$/.test(url.protocol) || BLOCK.test(url.hostname)) throw new Error("blocked url"); return url.href; }
async function getPage() {
  if (browser && page && !page.isClosed()) return page;
  const chromium = (await import("@sparticuz/chromium")).default as any;
  const puppeteer = (await import("puppeteer-core")).default as any;
  chromium.setGraphicsMode = false;
  browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true, defaultViewport: { width: 1280, height: 800 } });
  page = await browser.newPage(); return page;
}
async function snap(p: any) {
  const base64 = Buffer.from(await p.screenshot({ type: "png" })).toString("base64");
  const text = await p.evaluate(() => document.body?.innerText?.slice(0, 4000) || "");
  return { url: p.url(), title: await p.title(), base64, text, driver };
}
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = body.name || body.tool || "browser_snapshot"; const args = body.args || body;
    if (name.includes("takeover")) { driver = "user"; return Response.json({ ok: true, result: { driver, status: "You're driving" } }); }
    if (name.includes("handback")) { driver = "agent"; return Response.json({ ok: true, result: await snap(await getPage()) }); }
    if (driver === "user" && !name.includes("snapshot") && !name.includes("screenshot"))
      return Response.json({ ok: false, error: "paused: you are driving - hand it back" });
    const p = await getPage();
    if (name.includes("navigate")) { await p.goto(safeUrl(args.url), { waitUntil: "domcontentloaded", timeout: 30000 }); await new Promise(r => setTimeout(r, 800)); }
    else if (name.includes("click")) {
      if (args.url) await p.goto(safeUrl(args.url), { waitUntil: "domcontentloaded", timeout: 30000 });
      if (args.selector) await p.click(args.selector);
      else if (args.text) { const ok = await p.evaluate((t: string) => { const el: any = [...document.querySelectorAll("a,button")].find((e: any) => e.innerText?.trim().toLowerCase().includes(t.toLowerCase())); if (el) { el.click(); return true; } return false; }, args.text); if (!ok) throw new Error("not found: " + args.text); }
      await new Promise(r => setTimeout(r, 1200));
    } else if (name.includes("fill")) {
      if (args.url) await p.goto(safeUrl(args.url), { waitUntil: "domcontentloaded", timeout: 30000 });
      const type = await p.$eval(args.selector, (el: any) => el.type).catch(() => "");
      if (type === "password") throw new Error("password fields refused");
      await p.type(args.selector, String(args.value || ""));
      if (args.submit) { await p.keyboard.press("Enter"); await new Promise(r => setTimeout(r, 1500)); }
    } else if (name.includes("scroll")) await p.evaluate((y: number) => window.scrollBy(0, y), args.y || 600);
    return Response.json({ ok: true, result: await snap(p) });
  } catch (e: any) { return Response.json({ ok: false, error: String(e?.message || e).slice(0, 300) }); }
}
