#!/usr/bin/env bash
# Installs PowerShell 7 into ~/.local/pwsh so the in-app terminal can run it.
set -euo pipefail

VERSION="${PWSH_VERSION:-7.4.6}"
DEST="${PWSH_PREFIX:-$HOME/.local/pwsh}"
URL="https://github.com/PowerShell/PowerShell/releases/download/v${VERSION}/powershell-${VERSION}-linux-x64.tar.gz"

if [ -x "$DEST/pwsh" ]; then
  echo "PowerShell already installed at $DEST/pwsh"
  "$DEST/pwsh" -NoLogo -NoProfile -Command '$PSVersionTable.PSVersion.ToString()'
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading PowerShell $VERSION…"
curl -sSL -o "$tmp/pwsh.tar.gz" "$URL"

mkdir -p "$DEST"
tar -xzf "$tmp/pwsh.tar.gz" -C "$DEST"
chmod +x "$DEST/pwsh"

echo "Installed:"
"$DEST/pwsh" -NoLogo -NoProfile -Command '$PSVersionTable.PSVersion.ToString()'
