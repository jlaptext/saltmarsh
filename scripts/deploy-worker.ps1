<# Redeploy the Cloudflare Worker after code or wrangler.toml changes.
   Usage: powershell -ExecutionPolicy Bypass -File .\scripts\deploy-worker.ps1 #>
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $Root 'worker')
npm ci --no-fund --no-audit | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
npm test
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Unit tests failed — not deploying.' }
$out = npx wrangler deploy 2>&1 | Out-String
Write-Host $out
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Worker deploy failed.' }
$m = [regex]::Match($out, 'https://[a-z0-9\-\.]+\.workers\.dev')
Pop-Location
if ($m.Success) { Set-Content -Encoding ascii -Path (Join-Path $Root 'frontend\config.js') -Value "// Written by scripts/deploy-worker.ps1`nwindow.SALTMARSH_CONFIG = { WORKER_URL: `"$($m.Value)`" };`n"; Write-Host "Worker: $($m.Value)" -ForegroundColor Green }
