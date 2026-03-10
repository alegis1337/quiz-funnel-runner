#!/bin/bash

# ╔══════════════════════════════════════════════════════════╗
# ║         Quiz Funnel Runner — Скрипт запуска             ║
# ╚══════════════════════════════════════════════════════════╝

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║       📱 Quiz Funnel Runner — Запуск            ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════╝${NC}"
echo ""

# Проверяем Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js не найден! Установите с https://nodejs.org${NC}"
    exit 1
fi

NODE_VERSION=$(node -v)
echo -e "${GREEN}✓ Node.js: ${NODE_VERSION}${NC}"

# Проверяем npm
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm не найден!${NC}"
    exit 1
fi

# Устанавливаем зависимости
echo ""
echo -e "${YELLOW}📦 Устанавливаю зависимости...${NC}"
npm install

# Устанавливаем Playwright браузер
echo ""
echo -e "${YELLOW}🌐 Устанавливаю браузер Chromium (Playwright)...${NC}"
npx playwright install chromium

# Сборка UI
echo ""
echo -e "${YELLOW}🔨 Собираю UI...${NC}"
npm run build

echo ""
echo -e "${GREEN}════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ Всё готово! Запускаю приложение...${NC}"
echo -e "${GREEN}════════════════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}🚀 Backend + UI: http://localhost:3001${NC}"
echo -e "${YELLOW}   Нажмите Ctrl+C для остановки${NC}"
echo ""

# Запускаем только backend (он сам отдаёт UI из dist/)
node server/index.js
