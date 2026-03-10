@echo off
chcp 65001 >nul 2>&1
title Quiz Funnel Runner

echo.
echo ==========================================
echo   Quiz Funnel Runner - Starting...
echo ==========================================
echo.

cd /d "%~dp0"

echo [1/3] Installing Node dependencies...
call npm install --silent
if errorlevel 1 (
    echo ERROR: npm install failed
    pause
    exit /b 1
)

echo [2/3] Building UI...
call node_modules\.bin\vite build --silent
if errorlevel 1 (
    echo ERROR: vite build failed
    pause
    exit /b 1
)

echo [3/3] Launching Electron app...
echo.
echo NOTE: Make sure Python is installed and run:
echo   pip install playwright
echo   playwright install chromium
echo.
call node_modules\.bin\electron electron/main.js
