@echo off
title SEO Copilot Starter
echo Starting SEO Copilot Writer...
cd /d %~dp0

echo Cleaning up previous server processes on port 5173...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr /r /c:":5173 *[^ ]* *LISTENING"') do (
  echo Killing process %%a using port 5173...
  taskkill /f /pid %%a >nul 2>&1
)

ping 127.0.0.1 -n 2 >nul

echo Starting Vite dev server...
start cmd /k "cmd /c npm run dev"
ping 127.0.0.1 -n 3 >nul
start http://localhost:5173
exit
