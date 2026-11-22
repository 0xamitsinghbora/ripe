@echo off
title Flow - [5] Expo Metro Bundler (:8081)
color 0F
echo ===================================================
echo   Flow: Expo Metro Bundler on Port 8081
echo ===================================================
echo.

cd /d "%~dp0..\.."
npx expo start

echo.
echo Metro bundler process ended.
pause
