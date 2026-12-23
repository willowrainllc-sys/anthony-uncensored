# Remote companion + browser extension

Pair a browser or desktop with your Anthony Uncensored / FreeChat
Uncensored account so commands you queue at `/remote` run there —
like a personal Chrome-extension companion.

## Browser extension (Chrome / Edge / Brave)

1. Download `extension.zip` from `/remote` (or `/api/companion/extension.zip`) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick the unzipped folder.
3. Sign in at `/remote`, click **Get pairing code**.
4. Click the extension icon, pick Anthony or FreeChat, enter the code, **Pair this browser**.
5. Back at `/remote` the device shows **online**. Queue Ping / Open URL / Get tabs / Page text / Screenshot and watch results come back.

Commands: `ping`, `open_url`, `get_tabs`, `get_page_text`, `click`,
`type`, `screenshot`. The extension never runs shell commands.
Revoke anytime at `/remote` or Disconnect in the popup — the device
token stops working immediately.

Chrome Web Store listing is not published yet; Load unpacked is the
install path until then.

## Desktop companion

- Windows: `companion.ps1 -Code ABC12345 -Server https://anthonyuncensored.com`
- macOS/Linux: `./companion.sh ABC12345 https://freechatuncensored.com`

It pairs, heartbeats, and runs `ping` / `open_url`. `shell` commands
run **only** if you start it with shell explicitly enabled
(`-AllowShell` / `ALLOW_SHELL=1`) on your own machine.

## Honest limits

- The relay store is in-memory per server instance: pairing/control
  works while the instance is warm; a cold restart drops devices and
  you pair again with a fresh code. Durable storage needs a DB table,
  e.g. `remote_devices(id, owner_key, name, kind, token_hash,
  paired_at, last_seen)` + `remote_commands(id, device_id, type, args,
  status, result, queued_at, finished_at)` + `remote_pair_codes
  (code_hash, owner_key, expires_at)`.
- Pairing codes are one-time and expire in 10 minutes. Device tokens
  are stored hashed server-side; treat the extension/companion token
  like a password for that device.

## Obscura AI browser (MCP)

Obscura is the team's AI browser: a local headless browser with 38 MCP
tools (navigate, snapshot, markdown, links, forms, tabs, screenshot).
It cannot run inside Vercel, so run the bridge on your computer or a
team tower:

```sh
node obscura-mcp-bridge.mjs --obscura /path/to/obscura
cloudflared tunnel --url http://127.0.0.1:8934   # or: tailscale funnel 8934
```

Then in Anthony/FreeChat: MCP panel → **Obscura (AI browser)** →
Settings: endpoint `https://<your-tunnel-host>/mcp`, API key = the
bridge token it prints. Save, flip it on, Test lists 38 tools.
Read tools run directly; click/fill/type/evaluate/cookies ask for
approval first.

Stripped/authorized-only: the bridge always runs Obscura with
`--obey-robots` and refuses `--stealth` / identity / proxy /
private-network flags. Public pages and sites you own or are
authorized to automate only — no bot-protection evasion. Never tunnel
Obscura directly; it has no auth, the bridge token is the lock.
