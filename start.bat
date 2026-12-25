@echo off
chcp 65001 >nul
title سامانه هوشمند مدیریت دفتر فنی

echo [1/3] Checking PostgreSQL service...
net start postgresql-x64-16 >nul 2>&1

echo [2/3] Starting Go Backend on http://localhost:8081 ...
start "Daftar-Fani Backend (8081)" cmd /k "cd /d "%~dp0backend" && "C:\Program Files\Go\bin\go.exe" run ./cmd/server"

echo [3/3] Starting Next.js Frontend on http://localhost:3001 ...
start "Daftar-Fani Frontend (3001)" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev -- -p 3001 -H 127.0.0.1"

timeout /t 4 >nul
start http://localhost:3001/login
echo Done! Close the two opened terminal windows to stop the servers.
