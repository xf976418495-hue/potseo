@echo off
title PotSEO ChatGPT Local Bridge
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" bridge-server.js --open
  pause
  exit /b %errorlevel%
)
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 18+ is required, or download the Windows Portable package from potseo.com.
  pause
  exit /b 1
)
node bridge-server.js --open
pause
