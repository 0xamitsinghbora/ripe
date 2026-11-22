@echo off
title Flow - [3] Cloudflare Tunnel
color 0D
echo ===================================================
echo   Flow: Cloudflare Tunnel on Port 8000
echo ===================================================
echo.

cd /d "%~dp0..\.."
cloudflared tunnel --url http://localhost:8000

echo.
echo Tunnel process ended.
pause
