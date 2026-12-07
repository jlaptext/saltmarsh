<# Runs the automated tests: rules engine (v1.0 + v1.2), AI pipeline (stubbed), and two-player end-to-end games against a local Worker with the mock DM. #>
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $Root 'worker')
npm install --no-fund --no-audit | Out-Null
npm test; if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Unit tests failed' }
if (-not (Test-Path .dev.vars)) { Copy-Item .dev.vars.example .dev.vars }
(Get-Content .dev.vars -Raw) -replace 'MOCK_AI=0', 'MOCK_AI=1' | Set-Content .dev.vars -NoNewline
(Get-Content wrangler.toml -Raw) -replace '(?m)^\[ai\]\r?\nbinding = "AI"\r?\n', '' | Set-Content wrangler.mock.toml -Encoding ascii
$w = Start-Process -PassThru -NoNewWindow npx.cmd -ArgumentList 'wrangler','dev','--port','8787','--config','wrangler.mock.toml','--var','MAX_CAMPAIGNS_PER_DAY:50'
Start-Sleep 10
try { node test/e2e.mjs http://127.0.0.1:8787; if ($LASTEXITCODE -ne 0) { throw 'E2E failed' }; node test/e2e.v12.mjs http://127.0.0.1:8787; if ($LASTEXITCODE -ne 0) { throw 'v1.2 E2E failed' } } finally { Stop-Process -Id $w.Id -ErrorAction SilentlyContinue; Pop-Location }
Write-Host 'All tests passed.' -ForegroundColor Green
