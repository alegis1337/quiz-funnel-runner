@echo off
chcp 65001 >nul 2>&1
title Quiz Funnel Runner

echo.
echo  ========================================
echo   Quiz Funnel Runner
echo  ========================================
echo.

cd /d "%~dp0"

echo [1/4] Checking Node.js...
node -v >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found!
    echo Download from: https://nodejs.org
    pause
    exit /b 1
)
echo OK

echo [2/4] Installing Node packages...
if not exist node_modules (
    npm install --silent
)

echo [3/4] Checking Python packages...
python -c "import playwright" >nul 2>&1
if errorlevel 1 (
    echo Installing Python packages...
    pip install playwright requests pillow --quiet
    playwright install chromium
)

echo [4/4] Building UI...
if not exist dist\index.html (
    node_modules\.bin\vite build --silent
)

echo.
echo  Starting application...
echo.

node_modules\.bin\electron electron/main.js
