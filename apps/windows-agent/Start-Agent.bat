@echo off
title Folder Controller Agent
echo.
echo =======================================================
echo    Folder Controller Agent - Setup and Start
echo =======================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js 22+ from: https://nodejs.org/
    pause
    exit /b 1
)

echo [INFO] Node.js detected.
echo.

if not exist "node_modules" (
    echo [INFO] Installing dependencies...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
)

echo [INFO] Starting agent...
echo.

node src/index.js

pause