@echo off
cd /d "%~dp0"
set /p REPO=Paste your empty GitHub repository HTTPS URL: 
if not defined REPO exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\deploy-frontend.ps1" -RepoUrl "%REPO%"
pause
