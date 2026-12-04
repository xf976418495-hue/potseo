@echo off
title SEO Workspace Portal (Production Mode - Port 3000)
color 0A

echo ===================================================
echo    Starting SEO Workspace Portal in Production...
echo    Local URL: http://localhost:3000
echo ===================================================

:: Set production environment variables
set NODE_ENV=production
set PORT=3000

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    color 0C
    echo Error: Node.js is not installed. Please install Node.js first.
    pause
    exit /b 1
)

if exist "%~dp0ffmpeg\bin\ffmpeg.exe" (
    echo FFmpeg detected. High-quality video compression is ready.
) else (
    where ffmpeg >nul 2>nul
    if %errorlevel% neq 0 (
        color 0E
        echo Warning: FFmpeg is missing. Run install-ffmpeg-windows.bat first.
    )
)

echo Starting server on port 3000...
echo Keep this window open to keep the server running.
echo.

node server.js
pause
