@echo off
cd /d "%~dp0"
title Learning Buddy (docker compose)
docker --version >nul 2>&1
if errorlevel 1 (
  echo Docker is not installed or not running. Install / start Docker Desktop, then run this file again.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Created .env from .env.example. Put your Sarvam key in SARVAM_API_KEY for the AI features.
)
echo Building and starting everything. The first build takes a few minutes...
start "" cmd /c "timeout /t 90 >nul && start http://localhost:3000/admin"
docker compose up --build
pause
