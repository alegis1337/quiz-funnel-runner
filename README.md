# Quiz Funnel Runner

Десктопное приложение для автоматического прохождения квиз-воронок (lead generation quizzes). Использует AI для выбора ответов и Playwright для автоматизации браузера.

## Возможности

- Автоматическое прохождение квиз-воронок от начала до пейволла/чекаута
- AI-выбор ответов через любой OpenAI-совместимый API (Polza.ai, OpenAI, OpenRouter, Groq и др.)
- DOM-анализ экранов (не требует GPU или vision AI)
- Live-скриншоты каждого шага в реальном времени
- Поддержка: вопросы, формы ввода, email, дата рождения, счётчики/степперы, пейволлы
- Настраиваемые данные персоны (имя, email, возраст, рост, вес и т.д.)
- Запуск отдельных воронок или всех сразу
- Сохранение скриншотов и результатов

## Требования

- **Node.js** 18+ — [nodejs.org](https://nodejs.org/)
- **Python** 3.8+ — [python.org](https://www.python.org/)
- **API ключ** от любого OpenAI-совместимого провайдера:
  - [Polza.ai](https://polza.ai) (DeepSeek) — по умолчанию
  - [OpenAI](https://platform.openai.com/) (GPT-4o и др.)
  - [OpenRouter](https://openrouter.ai/) (любые модели)
  - [Groq](https://console.groq.com/) (Llama, бесплатный тариф)

## Установка

### 1. Клонировать репозиторий

```bash
git clone https://github.com/alegis1337/quiz-funnel-runner.git
cd quiz-funnel-runner
```

### 2. Установить Node.js зависимости

```bash
npm install
```

### 3. Установить Python зависимости

```bash
pip install requests playwright
```

### 4. Установить браузер Playwright

```bash
npx playwright install chromium
```

## Запуск

### 1. Собрать UI

```bash
npx vite build
```

### 2. Запустить приложение

```bash
npx electron electron/main.js
```

## Настройка AI

Приложение работает с любым OpenAI-совместимым API. В настройках (вкладка "Настройки"):

1. Выберите провайдера из быстрых пресетов или введите URL вручную
2. Укажите модель
3. Введите API ключ
4. Нажмите "Сохранить и проверить"

### Примеры провайдеров

| Провайдер | API URL | Модель | Ключ |
|-----------|---------|--------|------|
| Polza.ai | `https://polza.ai/api/v1/chat/completions` | `deepseek/deepseek-chat-v3-0324` | `pza_...` |
| OpenAI | `https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` | `sk-...` |
| OpenRouter | `https://openrouter.ai/api/v1/chat/completions` | `deepseek/deepseek-chat` | `sk-or-...` |
| Groq | `https://api.groq.com/openai/v1/chat/completions` | `llama-3.3-70b-versatile` | `gsk_...` |

> Без API ключа приложение работает в режиме эвристики (менее точный выбор ответов).

## Использование

1. Откройте приложение
2. На вкладке **Настройки** введите API ключ
3. На вкладке **Запуск**:
   - Добавьте URL воронок (или используйте стандартные)
   - Отредактируйте данные персоны при необходимости
   - Нажмите **"Запустить сканирование"** или **▶** рядом с конкретной воронкой
4. Наблюдайте за прогрессом в реальном времени (скриншоты + логи)
5. Результаты сохраняются в папке `results/`

## Структура проекта

```
quiz-funnel-runner/
├── electron/
│   ├── main.js          # Главный процесс Electron
│   └── preload.js       # IPC мост
├── runner/
│   └── runner.py        # Python автоматизация (Playwright)
├── src/
│   └── App.tsx          # React UI
├── dist/                # Собранный UI (после npx vite build)
├── results/             # Скриншоты и результаты (gitignored)
├── logs/                # Логи запусков (gitignored)
├── package.json
└── README.md
```

## Как это работает

1. **Playwright** открывает воронку в headless-браузере (эмуляция iPhone)
2. **DOM-анализ** определяет тип экрана: вопрос, форма ввода, email, пейволл и т.д.
3. **AI API** получает текст вопроса и варианты ответов, выбирает подходящий
4. **Автоматизация** кликает выбранный ответ, заполняет формы, переходит дальше
5. **Скриншоты** делаются на каждом шаге и отправляются в UI

## Решение проблем

**Python не найден** — убедитесь, что Python добавлен в PATH: `python --version`

**Playwright не установлен:**
```bash
pip install playwright
npx playwright install chromium
```

**API ключ не работает** — проверьте URL, модель и ключ в настройках, нажмите "Сохранить и проверить"

**Воронка не проходит** — некоторые сайты имеют антибот защиту; проверьте логи для деталей

## Тестовые воронки

- https://quiz.fitme.expert/intro-111
- https://madmuscles.com/funnel/default-uni-soft-new/step-one
- https://dance-bit.com/welcomeBellyRef

## Лицензия

MIT
