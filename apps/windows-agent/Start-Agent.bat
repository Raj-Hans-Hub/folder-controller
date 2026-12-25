@echo off
title Folder Controller Agent

REM Auto-elevate to Administrator
net session >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [INFO] Requesting Administrator privileges...
    powershell -Command "Start-Process '%~f0' -Verb RunAs"
    exit /b
)

color 0A

echo.
echo =======================================================
echo    Folder Controller Agent - Setup and Start
echo =======================================================
echo.

REM 1. Check Node.js
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js 22+ from: https://nodejs.org/
    pause
    exit /b 1
)

echo [INFO] Node.js detected.

REM 2. Install dependencies
if not exist "node_modules" (
    echo [INFO] Installing dependencies (first time only)...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
)

REM 3. Start agent
echo.
echo [INFO] Starting Folder Controller Agent...
echo Please paste your registration token when prompted.
echo.
node src/index.js

REM 4. After agent is set up, create auto-start task
echo.
echo [INFO] Agent stopped.

if exist "C:\ProgramData\FolderController\credentials.json" (
    echo.
    echo [INFO] Credentials found. Do you want to enable auto-start?
    choice /C YN /M "Enable auto-start"
    if errorlevel 2 goto :end
    if errorlevel 1 goto :create_task
) else (
    echo [ERROR] Credentials not found.
    goto :end
)

:create_task
echo.
echo [INFO] Creating auto-start task...
schtasks /create /tn "FolderControllerAgent" /tr "\"C:\Program Files\nodejs\node.exe\" src/index.js" /sc onlogon /rl highest /f /sd "%CD%"
if %ERRORLEVEL% EQU 0 (
    echo [SUCCESS] Auto-start task created!
    echo Agent will start automatically on every PC boot.
) else (
    echo [ERROR] Failed to create auto-start task.
)
goto :end

:end
echo.
pause