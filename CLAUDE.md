# Quiz Funnel Runner — claude.md
## Версия: v4.1

## Стек
- Electron (UI контейнер, запуск Python)
- React + TypeScript + Tailwind (интерфейс)
- Python 3 + Playwright (автоматизация браузера)
- Любой OpenAI-совместимый API (reasoning — выбор ответов)
- DOM-анализ (определение типа экрана — без vision AI)

## Структура
- electron/main.js — главный процесс Electron
- electron/preload.js — IPC мост
- runner/runner.py — Python автоматизация
- src/App.tsx — React UI
- dist/ — собранный UI (после npm run build)

## Как запустить
1. npm install
2. npx playwright install chromium
3. pip install requests playwright
4. npx vite build
5. npx electron electron/main.js
6. Ввести API ключ в настройках приложения

## Изменения v4.1
- Multi-AI: настраиваемый API URL, модель, ключ (любой OpenAI-совместимый провайдер)
- UI: пресеты провайдеров (Polza.ai, OpenAI, OpenRouter, Groq)
- UI: динамический badge провайдера в хедере
- Electron: передача apiUrl/apiModel в Python runner
- Runner: чтение apiUrl/apiModel из конфига
- README.md переписан для GitHub
- .gitignore добавлен

## Изменения v4.0
- UI: бело-голубая цветовая схема
- UI: редактируемые поля данных форм (имя, email, возраст, рост, вес, дата рождения, пол)
- UI: гиперссылки воронок (открываются в браузере)
- UI: автоскроллинг live-скриншотов
- UI: кнопка удаления всех результатов с двойным подтверждением
- UI: убрано системное меню (File, Edit и т.д.)
- UI: кнопка запуска отдельной воронки (▶)
- Runner: поддержка input[type="date"] (дата рождения)
- Runner: поддержка select'ов даты (день/месяц/год)
- Runner: обработка счётчиков/степперов (+/- кнопки, нумерованные элементы)
- Runner: расширенное определение пейволлов (URL-сигналы, новые ключевые слова)
- Runner: новые поля persona: birth_date, gender

## API
- Формат: OpenAI-совместимый (chat/completions)
- По умолчанию: Polza.ai / deepseek-chat-v3-0324
- Поддерживается: OpenAI, OpenRouter, Groq, Together, Mistral и др.

## Известные проблемы
- madmuscles.com — сильная антибот защита, может не проходить
- Некоторые SPA сайты не меняют URL между шагами
- DOM-анализ может не найти question_text на сильно кастомных сайтах
