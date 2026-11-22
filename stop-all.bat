@echo off
title Flow - Stopping All Services
echo ==========================================================
echo   Flow: Stopping All Services...
echo ==========================================================
echo.

powershell -ExecutionPolicy Bypass -File "%~dp0scripts\stop-all.ps1"
echo.
