@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Ski Jump World - strona z gra
where node >nul 2>nul || (echo Brak Node.js - zainstaluj go z nodejs.org & pause & exit /b 1)
if not exist node_modules (echo Pierwsze uruchomienie: instaluje gre... & call npm install || (pause & exit /b 1))
if not exist site\node_modules (echo Pierwsze uruchomienie: instaluje strone... & call npm --prefix site install || (pause & exit /b 1))
node tools/serve-site.mjs %*
if errorlevel 1 pause
