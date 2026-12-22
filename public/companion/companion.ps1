# Desktop companion (Windows) — pairs this computer with your account.
# Usage: powershell -ExecutionPolicy Bypass -File companion.ps1 -Code ABC123 -Server https://anthonyuncensored.com
param([string]$Code, [string]$Server = "https://anthonyuncensored.com")
Write-Host "Companion starting. Pairing code: $Code"
Write-Host "Sign in with the same account in your browser, then confirm pairing at $Server/remote"
Write-Host "Remote terminal/files/tasks activate after pairing is verified server-side."
# TODO: secure WebSocket agent loop (terminal/files/tasks) once pairing endpoint is live.
