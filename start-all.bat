@echo off
title Flow - Starting Full Stack
echo ==========================================================
echo   Flow: Launching Full Stack in Visible Windows
echo ==========================================================
echo.

set ROOT_DIR=%~dp0
if "%ROOT_DIR:~-1%"=="\" set ROOT_DIR=%ROOT_DIR:~0,-1%
cd /d "%ROOT_DIR%"

echo [1/5] Launching Ollama AI...
start "Flow - [1] Ollama AI" "%ROOT_DIR%\scripts\runners\run-ollama.bat"

echo [2/5] Launching FastAPI Backend on port 8000...
start "Flow - [2] Backend Server" "%ROOT_DIR%\scripts\runners\run-backend.bat"

echo [3/5] Launching Cloudflare Tunnel...
start "Flow - [3] Cloudflare Tunnel" "%ROOT_DIR%\scripts\runners\run-tunnel.bat"

echo [4/5] Launching Android Emulator and Port Forwarding...
start "Flow - [4] Android Emulator" "%ROOT_DIR%\scripts\runners\run-emulator.bat"

echo [5/5] Launching Expo Metro Bundler on port 8081...
start "Flow - [5] Expo Metro Bundler" "%ROOT_DIR%\scripts\runners\run-metro.bat"

echo.
echo ==========================================================
echo   All 5 service windows launched!
echo   You will see separate visible terminal windows on your
echo   desktop and taskbar for each service.
echo ==========================================================
echo.
