@echo off
title SEO Workspace Portal Starter
echo Starting SEO Workspace Portal...
cd /d %~dp0

echo Cleaning up previous server processes on ports 3000, 5173, 5174, 5175, 5176, 5177, 5178...
for %%p in (3000 5173 5174 5175 5176 5177 5178) do (
  for /f "tokens=5" %%a in ('netstat -aon ^| findstr /r /c:":%%p *[^ ]* *LISTENING"') do (
    echo Killing process %%a using port %%p...
    taskkill /f /pid %%a >nul 2>&1
  )
)

ping 127.0.0.1 -n 2 >nul

echo Starting Dev Server Workspace runner...
start cmd /k "cmd /c npm run dev"
ping 127.0.0.1 -n 4 >nul
start http://localhost:3000
exit
