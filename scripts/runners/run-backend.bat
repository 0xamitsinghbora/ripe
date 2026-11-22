@echo off
title Flow - [2] FastAPI Backend (:8000)
color 0A
echo ===================================================
echo   Flow: FastAPI Backend Server on Port 8000
echo ===================================================
echo.

cd /d "%~dp0..\..\server"
python main.py

echo.
echo Backend server process ended.
pause
