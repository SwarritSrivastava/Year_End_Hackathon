@echo off
cd /d "%~dp0"
title Manabi frontend (dev)
set NEXT_TELEMETRY_DISABLED=1
npm run dev
pause
