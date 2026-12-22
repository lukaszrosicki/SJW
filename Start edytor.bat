@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Ski Jump World - edytor
where node >nul 2>nul || (echo Brak Node.js - zainstaluj go z nodejs.org & pause & exit /b 1)
if not exist node_modules (echo Pierwsze uruchomienie: instaluje zaleznosci... & call npm install || (pause & exit /b 1))
node tools/launch.mjs dev
if errorlevel 1 pause
