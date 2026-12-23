#!/usr/bin/env node
/**
 * Obscura MCP companion bridge — the AI browser for Anthony/FreeChat.
 *
 * Obscura is a local Rust headless browser; it cannot run inside a
 * Vercel function. This bridge runs it on your computer / team tower:
 *
 *   Anthony/FreeChat (Vercel) --https tunnel--> this bridge (token auth)
 *     --> http://127.0.0.1:8933/mcp  (obscura mcp --http, loopback only)
 *
 * STRIPPED / AUTHORIZED-ONLY BUILD: this bridge always spawns Obscura
 * with --obey-robots and NEVER with --stealth, --identity, --proxy, or
 * --allow-private-network. Stealth/fingerprint evasion is refused, not
 * optional. Use it on public pages and sites you own or are authorized
 * to automate; respect robots.txt, rate limits, and site terms.
 *
 * Usage (Node 18+, obscura binary on PATH or --obscura <path>):
 *   node obscura-mcp-bridge.mjs
 *   node obscura-mcp-bridge.mjs --obscura ~/workspace/tools/obscura/obscura
 * Then expose ONLY this bridge (port 8934) over https, e.g.:
 *   cloudflared tunnel --url http://127.0.0.1:8934
 *   tailscale funnel 8934
 * In the app: MCP panel -> Obscura (AI browser) -> Settings:
 *   endpoint = https://<your-tunnel-host>/mcp
 *   API key  = the bridge token printed below
 * Flip Obscura on, hit Test — 38 browser tools should list.
 *
 * Options: --port 8934 (bridge), --obscura-port 8933, --obscura <path>,
 * --upstream URL (proxy an already-running obscura mcp --http).
 * Env: BRIDGE_TOKEN (reuse a token instead of generating one).
 * Security: token required on every /mcp request, constant-time compare.
 * Obscura MCP itself has no auth — never tunnel it directly.
 */
import http from "node:http";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
for (const banned of ["--stealth", "--identity", "--proxy", "--allow-private-network", "--platform"]) {
  if (args.some((a) => a === banned || a.startsWith(banned + "="))) {
    console.error(`Refused: ${banned} is stripped from this build (authorized/public automation only, no stealth evasion).`);
    process.exit(2);
  }
}
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const bridgePort = Number(opt("port", "8934"));
const obscuraPort = Number(opt("obscura-port", "8933"));
const upstream = opt("upstream", `http://127.0.0.1:${obscuraPort}/mcp`);
const token = process.env.BRIDGE_TOKEN || crypto.randomBytes(24).toString("base64url");

let child = null;
if (!args.includes("--upstream")) {
  const bin = opt("obscura", process.env.OBSCURA_BIN || "obscura");
  const argv = ["--obey-robots", "mcp", "--http", "--host", "127.0.0.1", "--port", String(obscuraPort)];
  console.log(`Starting Obscura (stripped, obey-robots, no stealth): ${bin} ${argv.join(" ")}`);
  child = spawn(bin, argv, { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, OBSCURA_ALLOW_PRIVATE_NETWORK: "" } });
  child.on("error", (e) => { console.error(`Could not start obscura (${e.message}). Install it or pass --obscura <path>.`); process.exit(1); });
  child.on("exit", (code) => { console.error(`Obscura exited (${code}). Bridge stopping.`); process.exit(code ?? 1); });
}

function authorized(req) {
  const presented = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!presented || presented.length !== token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(presented), Buffer.from(token));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://bridge.local");
  if (url.pathname === "/" || url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "obscura-mcp-bridge", mcp: "/mcp", stealth: false, obeyRobots: true }));
    return;
  }
  if (url.pathname !== "/mcp") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Only /mcp is proxied." }));
    return;
  }
  if (!authorized(req)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Bridge token required (Authorization: Bearer <token>)." } }));
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  try {
    const upstreamRes = await fetch(upstream, {
      method: req.method,
      headers: {
        "Content-Type": req.headers["content-type"] || "application/json",
        Accept: req.headers.accept || "application/json, text/event-stream",
        ...(req.headers["mcp-session-id"] ? { "Mcp-Session-Id": req.headers["mcp-session-id"] } : {}),
        ...(req.headers["mcp-protocol-version"] ? { "MCP-Protocol-Version": req.headers["mcp-protocol-version"] } : {}),
      },
      body: req.method === "GET" || req.method === "DELETE" ? undefined : body,
      signal: AbortSignal.timeout(120_000),
    });
    const headers = {};
    for (const name of ["content-type", "mcp-session-id", "cache-control"]) {
      const value = upstreamRes.headers.get(name);
      if (value) headers[name] = value;
    }
    res.writeHead(upstreamRes.status, headers);
    if (!upstreamRes.body) { res.end(); return; }
    for await (const chunk of upstreamRes.body) res.write(chunk);
    res.end();
  } catch (error) {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32002, message: `Obscura upstream unreachable at ${upstream}: ${error.message}. Give it a few seconds and retry Test.` } }));
  }
});

server.listen(bridgePort, "127.0.0.1", () => {
  console.log(`
Obscura MCP bridge listening on http://127.0.0.1:${bridgePort}/mcp
Upstream: ${upstream} (stripped: --obey-robots, no --stealth)

1. Expose ONLY the bridge over https (pick one):
     cloudflared tunnel --url http://127.0.0.1:${bridgePort}
     tailscale funnel ${bridgePort}
2. In Anthony/FreeChat: MCP panel -> Obscura (AI browser) -> Settings
     endpoint: https://<your-tunnel-host>/mcp
     API key:  ${token}
3. Save, flip Obscura ON, tap "Test · list agent tools" (38 tools).

Authorized/public pages only. Keep this terminal running while you
want the AI browser. The token is the only thing protecting it —
treat it like a password, never post it. Ctrl+C stops everything.`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child?.kill();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
