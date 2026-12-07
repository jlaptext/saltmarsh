<#
  One-time setup + deploy for the Ghosts of Saltmarsh AI Dungeon Master (Windows PowerShell 5.1+ or PowerShell 7).
  Run from the project folder:   powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
  What it does:
    1. Checks Node.js and Git.          4. Optionally sets an access code (password to create campaigns).
    2. Installs the Worker tools.       5. Deploys the Cloudflare Worker and writes frontend/config.js.
    3. Logs in to Cloudflare; native Workers AI needs no separate API key.
#>
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
function Step($t) { Write-Host "`n=== $t ===" -ForegroundColor Yellow }
function Need($cmd, $hint) { if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { Write-Host "Missing '$cmd'. $hint" -ForegroundColor Red; exit 1 } }

Step 'Checking prerequisites'
Need node 'Install Node.js LTS (22 or newer) from https://nodejs.org and reopen PowerShell.'
Need npm  'npm ships with Node.js — reinstall Node.js.'
Need git  'Install Git from https://git-scm.com/download/win and reopen PowerShell.'
$nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 22) { Write-Host "Node.js 22+ required (you have $(node -v))." -ForegroundColor Red; exit 1 }
Write-Host "Node $(node -v), npm $(npm -v), $(git --version)" -ForegroundColor Green

Step 'Installing Worker dependencies (wrangler)'
Push-Location worker
node src/content/ensure-book.mjs  # private book content is optional
npm ci --no-fund --no-audit
if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }

Step 'Logging in to Cloudflare (a browser window will open)'
npx wrangler whoami 2>$null | Out-String | Tee-Object -Variable who | Out-Null
if ($who -notmatch 'associated with the email') { npx wrangler login; if ($LASTEXITCODE -ne 0) { throw 'Cloudflare login failed' } }

Step 'Cloudflare Workers AI'
Write-Host 'The AI binding is included in wrangler.toml. No third-party API key is required.'

Step 'Allowed website origin'
$gh = Read-Host 'Your GitHub username (for https://USERNAME.github.io). Press Enter to allow any origin for now'
$toml = Get-Content wrangler.toml -Raw
if ($gh) { $origin = "https://$($gh.ToLower()).github.io"; $toml = $toml -replace 'ALLOWED_ORIGINS = "[^"]*"', "ALLOWED_ORIGINS = `"$origin,http://localhost:8080`""; Set-Content wrangler.toml $toml -NoNewline -Encoding ascii; Write-Host "Allowed origin: $origin" -ForegroundColor Green }
$toml = $toml -replace 'MOCK_AI = "1"', 'MOCK_AI = "0"'; Set-Content wrangler.toml $toml -NoNewline -Encoding ascii

Step 'Deploying the Worker'
$out = npx wrangler deploy 2>&1 | Out-String
Write-Host $out
if ($LASTEXITCODE -ne 0) { throw 'Deploy failed — see the messages above and docs/TROUBLESHOOTING.md' }
$m = [regex]::Match($out, 'https://[a-z0-9\-\.]+\.workers\.dev')
Step 'Protect campaign creation (strongly recommended)'
$ac = Read-Host 'Set a private campaign creation password now? (Y/n)'
if ($ac -notmatch '^[nN]') {
  Write-Host 'Enter a strong private password when Wrangler asks. It is stored only as a Cloudflare secret.' -ForegroundColor Cyan
  npx wrangler secret put ACCESS_CODE
  if ($LASTEXITCODE -ne 0) { throw 'Could not set ACCESS_CODE. Retry with npx wrangler secret put ACCESS_CODE.' }
}
Pop-Location
if ($m.Success) {
  $url = $m.Value
  Set-Content -Encoding ascii -Path 'frontend\config.js' -Value "// Written by scripts/setup.ps1`nwindow.SALTMARSH_CONFIG = { WORKER_URL: `"$url`" };`n"
  Write-Host "Worker live at $url  (saved to frontend/config.js)" -ForegroundColor Green
  try { $h = Invoke-RestMethod "$url/api/health"; Write-Host "Health check: ok=$($h.ok) model=$($h.model) aiBound=$($h.aiBound) mockAI=$($h.mockAI) accessCodeRequired=$($h.accessCodeRequired)" -ForegroundColor Green } catch { Write-Host 'Health check failed (DNS for new workers.dev subdomains can take a minute).' -ForegroundColor DarkYellow }
} else { Write-Host 'Could not find the Worker URL in the output. Copy it from above into frontend/config.js.' -ForegroundColor DarkYellow }

Step 'Next: publish the website on GitHub Pages'
Write-Host @"
1. Create an EMPTY repository on https://github.com/new (e.g. 'saltmarsh').
2. Run:   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -RepoUrl https://github.com/<you>/saltmarsh.git
3. On GitHub: Settings > Pages > Build and deployment > Source = "GitHub Actions".
4. Open https://<you>.github.io/saltmarsh/ on both phones and have fun!
"@
