@echo off
title Folder Controller Agent
color 0A

echo.
echo =======================================================
echo    Folder Controller Agent - Setup and Start
echo =======================================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed!
    echo.
    echo Please install Node.js 22+ from: https://nodejs.org/
    echo After installation, run this file again.
    echo.
    pause
    exit /b 1
)

REM Check if node_modules exists
if not exist "node_modules" (
    echo [INFO] Installing dependencies (first time only)...
    echo.
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
    echo.
    echo [INFO] Dependencies installed successfully.
    echo.
)

echo [INFO] Starting Folder Controller Agent...
echo.
echo Please paste your registration token when prompted.
echo.
node src/index.js

pause