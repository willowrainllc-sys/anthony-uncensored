# Obscura AI browser — whole system, stripped, team automation

One AI-browser contract for every app (Anthony Uncensored, FreeChat
Uncensored, Anthony ASI, team agents). Not a normal iframe browser:
the agent drives a real JS-rendering browser and the chat popup shows
the rendered page, steps, and which engine actually ran.

## Engine order (per app, same code path)

1. **Remote — your real Chrome** (paired extension at `/remote`):
   signed-in pages, real session. Gated by `PLAYWRIGHT_BRIDGE=extension`
   and a paired device online. Relay is in-memory per server instance
   today — durable relay tables are the known next fix.
2. **Obscura AI browser** (this doc): JS-rendered public/authorized
   pages, snapshot + real DOM click/fill + screenshot.
3. **Built-in fetch browser**: zero-setup fallback, no JS. Obscura
   failure falls back here and says so (`via` + `obscuraError`).

## Stripped Obscura server (team tower/VM, never in Vercel)

Obscura is a native Rust binary with a long-lived page; a Vercel
function cannot host it. Run it on a team machine behind an
authenticated https gateway/tunnel — never expose the raw MCP port.

```sh
# Authorized/public only. NO --stealth, no identity/proxy rotation,
# no fingerprint/TLS impersonation, no bot-protection evasion.
obscura --obey-robots \
  --user-agent "AnthonyFreeChat-Obscura/1.0 (+agent browser)" \
  mcp --http --slim --host 127.0.0.1 --port 8080
```

Slim tools: `browser_navigate`, `browser_snapshot`, `browser_click`,
`browser_fill`, `browser_evaluate` (internal fixed extraction only —
not exposed to agents), `browser_wait_for`, `browser_close`,
`browser_markdown`, `browser_screenshot`.

**Isolation:** one Obscura process holds ONE page (verified: navigate
then snapshot/click share state, no session id). Run one process per
agent/app on its own port, or a gateway that queues per owner.
Sharing one process across users mixes pages and cookies.

**Gateway must:** check `Authorization: Bearer <token>`, rate-limit,
log owner + target host, and refuse private/loopback targets. The
apps also refuse private targets before calling Obscura.

## Seat it in each app

Vercel env per project (Anthony, FreeChat, ASI alike):

```
OBSCURA_MCP_URL=https://<gateway-host>/mcp
OBSCURA_MCP_TOKEN=<gateway bearer>
```

No env = Obscura route off, built-in browser carries chat (current
production state until a gateway is seated). Redeploy after seating,
then verify signed-in: `search the web for …`, `open https://example.com
and click "Learn more"` — popup must show the rendered screenshot and
"Obscura AI browser", not "Built-in browser".

## Rules

- Authorized/public targets only; obey robots; identify honestly in
  the User-Agent. A site blocking the agent is a stop, not a puzzle.
- Click/type are writes: approval card in MCP panel, or the user's
  explicit click ask in that chat message.
- Never fill password/payment/secret fields in Obscura or built-in;
  signed-in work goes to Remote (user's own Chrome, user paired it).
- Label the engine that ran. Never call fetch-parse "Obscura" or a
  snapshot card a live viewport.
