@echo off
title Ripe - Stopping All Services
echo ==========================================================
echo   Ripe: Stopping All Services...
echo ==========================================================
echo.

powershell -ExecutionPolicy Bypass -File "%~dp0scripts\stop-all.ps1"
echo.
