// Anthony + FreeChat hosted-browser guard — BUG-002 fix (2026-12-26).
// Port of ASI-BROWSER-SEC-1 (asi-browser-security-fix-2026-12-26
// src-project/api/browser-guard.js) to the shared Anthony/FreeChat repo,
// with BROWSER-AUTO-ALLOW-1 semantics: signed-in open/navigate/read/crawl
// is auto-Allow, site remembered always, no popup; Ask only actual spend;
// secrets Deny human-only; unauthenticated Deny (route auth gate first).
// Pure helpers, unit-tested in all-bugs-fix-2026-12-26/bug002/.
// No secrets in code: owner-key fallback = BROWSER_OWNER_KEY or
// CONNECTORS_OWNER_KEY env (server-side agent calls only; the normal
// signed-in path is resolveSession() in lib/session, same as the MCP route).
import crypto from "node:crypto";
import { promises as dns } from "node:dns";

const ALLOWED_ORIGINS = new Set([
  "https://anthonyuncensored.com",
  "https://www.anthonyuncensored.com",
  "https://freechatuncensored.com",
  "https://www.freechatuncensored.com",
]);

export function corsOrigin(req: Request): string | null {
  const o = req.headers.get("origin") || "";
  if (ALLOWED_ORIGINS.has(o)) return o;
  if (
    process.env.BROWSER_ALLOW_LOCALHOST === "1" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)
  )
    return o;
  return null; // no CORS grant: same-origin + non-browser callers unaffected
}

function timingEq(a: string, b: string): boolean {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Server-side owner/agent key. Fail closed when env is not seated. */
export function ownerKeyOk(req: Request): boolean {
  const expected = (
    process.env.BROWSER_OWNER_KEY ||
    process.env.CONNECTORS_OWNER_KEY ||
    ""
  ).trim();
  if (!expected) return false;
  const given =
    req.headers.get("x-owner-key") ||
    req.headers.get("x-browser-owner-key") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return timingEq(given, expected);
}

// --- SSRF: private / metadata / numeric-IP forms (ASI/Vision port) ---
export function isPrivateHost(hostname: string): boolean {
  let h = String(hostname || "")
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "metadata.google.internal"
  )
    return true;
  if (h.includes(":")) {
    if (
      h === "::1" ||
      h === "::" ||
      /^fe[89ab]/.test(h) ||
      h.startsWith("fc") ||
      h.startsWith("fd")
    )
      return true;
    const m = h.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    const mh = h.match(/::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (m) h = m[1];
    else if (mh) {
      const a = parseInt(mh[1], 16);
      const b = parseInt(mh[2], 16);
      h = (a >> 8) + "." + (a & 255) + "." + (b >> 8) + "." + (b & 255);
    } else return false;
  }
  const parts = h.split(".");
  const num = (s: string) =>
    /^0x[0-9a-f]+$/.test(s)
      ? parseInt(s, 16)
      : /^0[0-7]+$/.test(s) && s.length > 1
        ? parseInt(s, 8)
        : /^\d+$/.test(s)
          ? parseInt(s, 10)
          : NaN;
  if (parts.every((p) => !isNaN(num(p)))) {
    let ip: number[];
    if (parts.length === 1) {
      const n = num(parts[0]);
      ip = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    } else if (parts.length === 4) ip = parts.map(num);
    else return true;
    const [a, b] = ip;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  return false;
}

export function safeUrl(u: unknown): URL {
  const url = new URL(String(u || ""));
  if (!/^https?:$/.test(url.protocol)) throw new Error("http/https only");
  if (url.username || url.password) throw new Error("credential URLs refused");
  if (isPrivateHost(url.hostname)) throw new Error("private hosts blocked");
  return url;
}

/** DNS rebinding guard: every resolved address must be public. */
export async function assertPublicDns(url: URL): Promise<void> {
  if (/^[\d.]+$/.test(url.hostname) || url.hostname.includes(":")) return;
  let addrs;
  try {
    addrs = await dns.lookup(url.hostname, { all: true });
  } catch {
    throw new Error("dns lookup failed");
  }
  if (!addrs.length || addrs.some((a) => isPrivateHost(a.address)))
    throw new Error("private hosts blocked (dns)");
}

// --- robots.txt (RFC 9309 core, agent token AnthonyBrowser, fallback *) ---
export function robotsAllowed(text: string, pathQuery: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; pattern: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let sawRule = false;
  for (const raw of String(text || "").replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === "user-agent") {
      if (!cur || sawRule) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
        sawRule = false;
      }
      cur.agents.push(val.toLowerCase());
    } else if (cur && (key === "allow" || key === "disallow")) {
      sawRule = true;
      if (val) cur.rules.push({ allow: key === "allow", pattern: val });
    } else if (cur) sawRule = true;
  }
  const pick = groups.filter((g) => g.agents.includes("anthonybrowser"));
  const rules = (pick.length ? pick : groups.filter((g) => g.agents.includes("*"))).flatMap(
    (g) => g.rules,
  );
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const anchored = r.pattern.endsWith("$");
    const pat = anchored ? r.pattern.slice(0, -1) : r.pattern;
    const re = new RegExp(
      "^" +
        pat
          .split("*")
          .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join(".*") +
        (anchored ? "$" : ""),
    );
    if (re.test(pathQuery) && (!best || pat.length > best.len || (pat.length === best.len && r.allow)))
      best = { allow: r.allow, len: pat.length };
  }
  return !best || best.allow;
}

export async function assertRobots(url: URL): Promise<void> {
  let text = "";
  try {
    const r = await fetch(url.origin + "/robots.txt", {
      headers: { "user-agent": "AnthonyBrowser/1.0" },
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (r.status >= 200 && r.status < 300) text = (await r.text()).slice(0, 512 * 1024);
  } catch {
    /* unreachable robots = no rules */
  }
  if (text && !robotsAllowed(text, url.pathname + url.search))
    throw new Error("robots.txt disallows this path");
}

// --- Allow/Deny/Ask classification — BROWSER-AUTO-ALLOW-1 ---
const MONEY_RE = /(checkout|payment|billing|subscribe|purchase|paywall|\/pay(\/|$|\?))/i;
const SPEND_RE =
  /\b(pay now|place order|complete (purchase|checkout|order)|confirm (payment|purchase|order)|buy now|subscribe now|checkout now)\b/i;
const SECRET_RE = /(password|passwd|otp|one[-_ ]?time|totp|secret|seed|mnemonic|api[-_ ]?key)/i;
const BROWSER_READ = new Set([
  "navigate", "open", "read", "crawl", "extract", "snapshot", "screenshot",
  "scroll", "takeover", "handback",
]);

/** Normalize UI/MCP action names: browser_navigate, navigate, action fields. */
export function normalizeAction(name: unknown): string {
  return String(name || "snapshot")
    .toLowerCase()
    .replace(/^browser[_-]/, "");
}
export function isBrowserRead(name: string): boolean {
  return BROWSER_READ.has(normalizeAction(name));
}
export type BrowserClass = "allow" | "ask" | "deny-secret";
export function classify(name: string, args: Record<string, unknown>): BrowserClass {
  const act = normalizeAction(name);
  const url = String(args?.url || "");
  if (act === "fill" && SECRET_RE.test(String(args?.selector || ""))) return "deny-secret";
  if (isBrowserRead(act)) return "allow"; // auto-allow, even reading a money page
  const spendText = [args?.text, args?.selector, args?.action].filter(Boolean).join(" ");
  if (SPEND_RE.test(spendText)) return "ask";
  if (url && MONEY_RE.test(url) && /(click|fill|submit)/.test(act)) return "ask";
  return "allow";
}

// Site allowlist remembered always (warm-instance; response says so
// honestly). Keyed per identity, host only, no paths/secrets.
const siteAllowlist = new Map<string, Set<string>>();
export function rememberSite(id: string, url: string): string | null {
  try {
    const host = new URL(String(url)).hostname.toLowerCase();
    if (!siteAllowlist.has(id)) siteAllowlist.set(id, new Set());
    siteAllowlist.get(id)!.add(host);
    return host;
  } catch {
    return null;
  }
}
export function siteAllowed(id: string, url: string): boolean {
  try {
    return !!(siteAllowlist.get(id) || new Set()).has(
      new URL(String(url)).hostname.toLowerCase(),
    );
  } catch {
    return false;
  }
}

// --- rate limit (warm-instance, per identity+IP and global) ---
const buckets = new Map<string, number[]>();
export function rateOk(key: string, limit: number, windowMs: number, now?: number): boolean {
  const t = now || Date.now();
  const arr = (buckets.get(key) || []).filter((x) => t - x < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(t);
  buckets.set(key, arr);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
