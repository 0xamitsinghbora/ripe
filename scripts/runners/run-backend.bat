@echo off
title Ripe - [2] API Server (:8000)
color 0A
cd /d "%~dp0..\..\server"
if not exist node_modules call npm install
if not exist .env copy .env.example .env >nul
call npm run dev
pause
