<# Commit and push the project to GitHub. The included GitHub Actions workflow publishes /frontend to GitHub Pages.
   First time:  .\scripts\deploy-frontend.ps1 -RepoUrl https://github.com/<you>/saltmarsh.git
   Later:       .\scripts\deploy-frontend.ps1 -Message "Tweak colors" #>
param([string]$RepoUrl = '', [string]$Message = 'Update Saltmarsh')
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
if (Select-String -Path 'frontend\config.js' -Pattern 'sk-ant-' -Quiet) { throw 'frontend/config.js contains what looks like an API key! Never put keys in the frontend.' }
if (-not (Test-Path .git)) { git init -b main | Out-Null }
if ($RepoUrl) { if (git remote | Select-String -Quiet '^origin$') { git remote set-url origin $RepoUrl } else { git remote add origin $RepoUrl } }
git add -A
git status --short
git commit -m $Message 2>$null | Out-Null
git push -u origin main
if ($LASTEXITCODE -ne 0) { throw 'git push failed. Check the repo URL and that you are signed in to GitHub (Git Credential Manager will prompt).' }
$remote = git remote get-url origin
if ($remote -match 'github\.com[:/](.+?)/(.+?)(\.git)?$') { Write-Host "`nPages URL (after the Action finishes, ~1 min): https://$($Matches[1].ToLower()).github.io/$($Matches[2])/" -ForegroundColor Green }
Write-Host 'If this is the first push: GitHub repo > Settings > Pages > Source = GitHub Actions.'
