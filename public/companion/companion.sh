#!/usr/bin/env bash
# Desktop companion (macOS/Linux) — pairs this computer with your account.
# Usage: ./companion.sh ABC123 https://anthonyuncensored.com
CODE="${1:-}"; SERVER="${2:-https://anthonyuncensored.com}"
echo "Companion starting. Pairing code: $CODE"
echo "Sign in with the same account in your browser, then confirm pairing at $SERVER/remote"
echo "Remote terminal/files/tasks activate after pairing is verified server-side."
# TODO: secure WebSocket agent loop (terminal/files/tasks) once pairing endpoint is live.
