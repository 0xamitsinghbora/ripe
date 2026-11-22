@echo off
title Flow - [1] Ollama AI
color 0B
echo ===================================================
echo   Flow: Ollama AI Service
echo ===================================================
echo.

cd /d "%~dp0..\.."

curl -s --connect-timeout 1 http://127.0.0.1:11434 >nul 2>&1
if %errorlevel% equ 0 (
    echo Ollama is already running and responding on port 11434.
    echo Service is ready!
    pause
    exit /b 0
)

if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" (
    "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" serve
) else (
    ollama serve
)

echo.
echo Ollama process ended.
pause
