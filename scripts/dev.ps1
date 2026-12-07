<# Run everything locally with the free offline mock DM (no API key needed).
   Usage: powershell -ExecutionPolicy Bypass -File .\scripts\dev.ps1     (add -RealAI to use live Workers AI; may consume your quota) #>
param([switch]$RealAI)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $Root 'worker')
node src/content/ensure-book.mjs  # private book content is optional
npm install --no-fund --no-audit | Out-Null
if (-not (Test-Path .dev.vars)) { Copy-Item .dev.vars.example .dev.vars }
$vars = Get-Content .dev.vars -Raw
if ($RealAI) { $vars = $vars -replace 'MOCK_AI=1', 'MOCK_AI=0' } else { $vars = $vars -replace 'MOCK_AI=0', 'MOCK_AI=1'; if ($vars -notmatch 'MOCK_AI') { $vars += "`nMOCK_AI=1" } }
Set-Content .dev.vars $vars -NoNewline
if ($RealAI) { npx wrangler whoami; if ($LASTEXITCODE -ne 0) { throw 'Run npx wrangler login first.' } }
if ($RealAI) {
  $worker = Start-Process -PassThru -NoNewWindow npx.cmd -ArgumentList 'wrangler','dev','--port','8787','--ip','0.0.0.0'
} else {
  (Get-Content wrangler.toml -Raw) -replace '(?m)^\[ai\]\r?\nbinding = "AI"\r?\n', '' | Set-Content wrangler.mock.toml -Encoding ascii
  $worker = Start-Process -PassThru -NoNewWindow npx.cmd -ArgumentList 'wrangler','dev','--port','8787','--config','wrangler.mock.toml','--ip','0.0.0.0'
}
Pop-Location
$web = Start-Process -PassThru -NoNewWindow node -ArgumentList (Join-Path $Root 'scripts\serve.mjs'),'8080'
Start-Sleep 6
$ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(127|169)\.' } | Select-Object -First 1).IPAddress
Write-Host "`nOpen http://localhost:8080 and enter server URL http://localhost:8787" -ForegroundColor Green
if ($ip) { Write-Host "Phones on the same Wi-Fi: http://$($ip):8080 with server http://$($ip):8787" -ForegroundColor Green }
Write-Host 'Press Ctrl+C to stop.'
try { Wait-Process -Id $worker.Id } finally { Stop-Process -Id $web.Id -ErrorAction SilentlyContinue; Stop-Process -Id $worker.Id -ErrorAction SilentlyContinue }
