@echo off
cd /d "%~dp0"
if not exist node_modules\three\build\three.module.js (
 call npm ci --ignore-scripts --omit=dev || exit /b 1
)
start "" http://127.0.0.1:8040
node server.mjs
pause
