@echo off
title Ripe - [4] Android Emulator and ADB
color 09
echo ===================================================
echo   Ripe: Android Emulator and ADB Forwarding
echo ===================================================
echo.

cd /d "%~dp0..\.."

adb get-state 2>nul | findstr "device" >nul
if %errorlevel% equ 0 goto device_ready

echo Launching Android Emulator...
start "" emulator -avd Small_Phone
echo Waiting for device to connect to ADB...
adb wait-for-device

:device_ready
echo Device is connected.

echo.
echo Ensuring any previous app instance is cleanly stopped...
adb shell am force-stop com.ripe.app >nul 2>&1

echo.
echo Setting up ADB reverse port forwarding...
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8081 tcp:8081

echo.
echo ===================================================
echo   ADB Port Forwarding Active!
echo   tcp:8000 -^> Backend Server on Port 8000
echo   tcp:8081 -^> Metro Bundler on Port 8081
echo ===================================================
echo.
echo Emulator is ready. Metro bundler will connect cleanly.
pause
