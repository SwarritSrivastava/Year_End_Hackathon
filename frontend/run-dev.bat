@echo off
cd /d "%~dp0"
title Learning Buddy frontend (dev)
set NEXT_TELEMETRY_DISABLED=1
npm run dev
pause
