# Desktop companion (Windows) — pairs this computer with your account and
# runs commands you queue at /remote: ping, open_url, and shell ONLY if
# you opt in with -AllowShell on your own machine.
# Usage: powershell -ExecutionPolicy Bypass -File companion.ps1 -Code ABC12345 -Server https://anthonyuncensored.com
param([string]$Code, [string]$Server = "https://anthonyuncensored.com", [switch]$AllowShell)
if (-not $Code) { Write-Host "Usage: companion.ps1 -Code <pairing-code> [-Server <url>] [-AllowShell]"; exit 1 }

$claim = Invoke-RestMethod -Method Post -Uri "$Server/api/remote" -ContentType "application/json" `
  -Body (@{ action = "claim"; code = $Code; kind = "companion"; name = $env:COMPUTERNAME } | ConvertTo-Json)
if (-not $claim.token) { Write-Host "Pairing failed."; exit 1 }
$headers = @{ Authorization = "Bearer $($claim.token)" }
Write-Host "Paired with $Server. Polling for commands (Ctrl+C to stop). Shell: $AllowShell"

while ($true) {
  try {
    $resp = Invoke-RestMethod -Method Post -Uri "$Server/api/remote" -ContentType "application/json" `
      -Headers $headers -Body (@{ action = "poll"; wait = 20000 } | ConvertTo-Json)
    foreach ($cmd in @($resp.commands)) {
      $ok = $true; $result = ""
      try {
        switch ($cmd.type) {
          "ping" { $result = "pong from $env:COMPUTERNAME" }
          "open_url" { Start-Process ([string]$cmd.args.url); $result = "Opened $($cmd.args.url)" }
          "shell" {
            if (-not $AllowShell) { throw "Shell disabled. Restart companion with -AllowShell to opt in." }
            $result = (Invoke-Expression ([string]$cmd.args.command) | Out-String)
            if ($result.Length -gt 8000) { $result = $result.Substring(0, 8000) }
          }
          default { throw "Unsupported in desktop companion: $($cmd.type) (use the browser extension)" }
        }
      } catch { $ok = $false; $result = $_.Exception.Message }
      Invoke-RestMethod -Method Post -Uri "$Server/api/remote" -ContentType "application/json" `
        -Headers $headers -Body (@{ action = "ack"; commandId = $cmd.id; ok = $ok; result = [string]$result } | ConvertTo-Json) | Out-Null
      Write-Host "$($cmd.type): $(if ($ok) { 'ok' } else { 'error' })"
    }
  } catch {
    Write-Host "Poll error: $($_.Exception.Message)"
    Start-Sleep -Seconds 5
  }
}
