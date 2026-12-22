#!/usr/bin/env bash
# Desktop companion (macOS/Linux) — pairs this computer with your account
# and runs commands you queue at /remote: ping, open_url, and shell ONLY
# if you opt in with ALLOW_SHELL=1 on your own machine.
# Usage: ./companion.sh ABC12345 https://anthonyuncensored.com
set -euo pipefail
CODE="${1:-}"; SERVER="${2:-https://anthonyuncensored.com}"
if [ -z "$CODE" ]; then echo "Usage: $0 <pairing-code> [server]"; exit 1; fi
command -v curl >/dev/null && command -v python3 >/dev/null || { echo "Needs curl + python3."; exit 1; }

claim=$(curl -s -X POST "$SERVER/api/remote" -H 'Content-Type: application/json' \
  -d "{\"action\":\"claim\",\"code\":\"$CODE\",\"kind\":\"companion\",\"name\":\"$(hostname)\"}")
TOKEN=$(printf '%s' "$claim" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("token",""))')
if [ -z "$TOKEN" ]; then echo "Pairing failed: $claim"; exit 1; fi
echo "Paired with $SERVER. Polling for commands (Ctrl+C to stop). Shell: ${ALLOW_SHELL:-off}"

while true; do
  resp=$(curl -s -X POST "$SERVER/api/remote" -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" -d '{"action":"poll","wait":20000}' || echo '{}')
  RESP="$resp" python3 - "$SERVER" "$TOKEN" <<'PY'
import json, os, subprocess, sys, urllib.request
server, token = sys.argv[1], sys.argv[2]
try:
    data = json.loads(os.environ.get("RESP") or "{}")
except Exception:
    data = {}
for cmd in data.get("commands", []):
    ok, result = True, ""
    try:
        args = cmd.get("args") or {}
        if cmd["type"] == "ping":
            result = f"pong from {os.uname().nodename}"
        elif cmd["type"] == "open_url":
            url = str(args.get("url", ""))
            opener = "open" if sys.platform == "darwin" else "xdg-open"
            subprocess.Popen([opener, url])
            result = f"Opened {url}"
        elif cmd["type"] == "shell":
            if os.environ.get("ALLOW_SHELL") != "1":
                raise RuntimeError("Shell disabled. Restart companion with ALLOW_SHELL=1 to opt in.")
            out = subprocess.run(str(args.get("command", "")), shell=True,
                                 capture_output=True, text=True, timeout=60)
            result = (out.stdout + out.stderr)[:8000]
            ok = out.returncode == 0
        else:
            raise RuntimeError(f"Unsupported in desktop companion: {cmd['type']} (use the browser extension)")
    except Exception as e:
        ok, result = False, str(e)
    req = urllib.request.Request(
        f"{server}/api/remote",
        data=json.dumps({"action": "ack", "commandId": cmd["id"], "ok": ok, "result": result}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=15).read()
    except Exception:
        pass
    print(f"{cmd['type']}: {'ok' if ok else 'error'}")
PY
done
