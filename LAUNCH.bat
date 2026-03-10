@echo off
chcp 65001 >nul 2>&1
title Quiz Funnel Runner

echo.
echo ========================================
echo   Quiz Funnel Runner
echo ========================================
echo.

:: Check Node.js
node -v >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Download from nodejs.org
    pause
    exit /b 1
)

:: Check Python
python -v >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Download from python.org
    pause
    exit /b 1
)

echo [1/5] Installing Node dependencies...
call npm install --silent

echo [2/5] Installing Python dependencies...
pip install requests playwright pillow --quiet

echo [3/5] Installing Playwright browser...
playwright install chromium --quiet 2>nul
python -m playwright install chromium --quiet 2>nul

echo [4/5] Building UI...
call node_modules\.bin\vite build --silent

echo [5/5] Starting app...
echo.
echo ========================================
echo   Open: http://localhost (auto-opens)
echo ========================================
echo.

node_modules\.bin\electron electron/main.js
