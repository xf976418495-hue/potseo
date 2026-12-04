@echo off
title Install FFmpeg and restart SEO Workspace
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-ffmpeg-windows.ps1"
echo.
pause
