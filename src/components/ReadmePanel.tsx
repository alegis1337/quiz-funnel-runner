import { Terminal, CheckCircle, AlertCircle, FolderOpen, Smartphone, Bot } from 'lucide-react';

function CodeBlock({ children, label }: { children: string; label?: string }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl overflow-hidden mt-2 mb-3">
      {label && (
        <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 border-b border-gray-700">
          <Terminal className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-gray-400 text-xs font-medium">{label}</span>
        </div>
      )}
      <pre className="px-4 py-3 font-mono text-sm text-green-400 overflow-x-auto whitespace-pre-wrap">
        <code>{children}</code>
      </pre>
    </div>
  );
}

function Step({ num, title, children }: { num: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 mb-6">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm">
        {num}
      </div>
      <div className="flex-1">
        <div className="text-white font-semibold text-sm mb-1">{title}</div>
        <div className="text-gray-400 text-sm">{children}</div>
      </div>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="w-5 h-5 text-indigo-400" />
        <h2 className="text-white font-bold text-base">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function ReadmePanel() {
  return (
    <div className="p-4 space-y-2 max-w-3xl">

      {/* Hero */}
      <div className="bg-gradient-to-r from-indigo-900/40 to-purple-900/40 border border-indigo-700/50 rounded-2xl p-5 mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Smartphone className="w-7 h-7 text-indigo-400" />
          <div>
            <h1 className="text-white font-bold text-xl">Quiz Funnel Runner</h1>
            <p className="text-indigo-300 text-xs">Автоматический обход квиз-воронок с эмуляцией iPhone</p>
          </div>
        </div>
        <p className="text-gray-300 text-sm leading-relaxed mt-3">
          Программа открывает сайты в мобильном режиме iPhone, сама проходит все шаги опроса,
          делает настоящие скриншоты каждого экрана и сохраняет результаты по папкам.
        </p>
      </div>

      {/* Запуск */}
      <Section title="Как запустить" icon={Terminal}>

        <div className="bg-yellow-900/20 border border-yellow-700/40 rounded-xl p-3 mb-4 flex gap-2">
          <AlertCircle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <p className="text-yellow-300 text-xs">
            Нужен <strong>Node.js v18+</strong>. Проверьте: <code className="bg-gray-800 px-1 rounded">node -v</code>.
            Если не установлен — скачайте с <strong>nodejs.org</strong>
          </p>
        </div>

        <div className="mb-4">
          <div className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
            <span className="bg-green-600 text-white text-xs px-2 py-0.5 rounded-full">Рекомендуется</span>
            Способ 1 — один процесс
          </div>
          <Step num={1} title="Установить зависимости">
            <CodeBlock label="Терминал">{`npm install`}</CodeBlock>
          </Step>
          <Step num={2} title="Установить браузер Playwright (один раз, ~150MB)">
            <CodeBlock label="Терминал">{`npx playwright install chromium`}</CodeBlock>
          </Step>
          <Step num={3} title="Собрать UI">
            <CodeBlock label="Терминал">{`npm run build`}</CodeBlock>
          </Step>
          <Step num={4} title="Запустить сервер">
            <CodeBlock label="Терминал">{`node server/index.js`}</CodeBlock>
            После запуска откройте в браузере: <code className="bg-gray-800 px-1.5 py-0.5 rounded text-green-400 text-xs">http://localhost:3001</code>
          </Step>
        </div>

        <div className="border border-gray-700 rounded-xl p-4 mb-4">
          <div className="text-white font-semibold text-sm mb-3">
            Способ 2 — режим разработки (два терминала)
          </div>
          <CodeBlock label="Терминал 1 — Backend">{`node server/index.js`}</CodeBlock>
          <CodeBlock label="Терминал 2 — Frontend">{`npm run dev`}</CodeBlock>
          <p className="text-gray-500 text-xs">Затем открыть: <code className="text-green-400">http://localhost:5173</code></p>
        </div>

        <div className="border border-gray-700 rounded-xl p-4">
          <div className="text-white font-semibold text-sm mb-3">
            Способ 3 — автоматические скрипты
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-gray-400 text-xs mb-1">macOS / Linux:</div>
              <CodeBlock>{`chmod +x start.sh\n./start.sh`}</CodeBlock>
            </div>
            <div>
              <div className="text-gray-400 text-xs mb-1">Windows:</div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 font-mono text-sm text-green-400 mt-2">
                Дважды кликнуть <br/><span className="text-yellow-400">start.bat</span>
              </div>
            </div>
          </div>
        </div>
      </Section>

      {/* Поведение бота */}
      <Section title="Поведение бота" icon={Bot}>
        <div className="grid grid-cols-2 gap-2">
          {[
            { type: 'question', color: 'blue', label: 'Вопрос', action: 'Кликает первый вариант ответа' },
            { type: 'input', color: 'purple', label: 'Ввод данных', action: 'John / 170 см / 65 кг / 30 лет' },
            { type: 'email', color: 'indigo', label: 'Email', action: 'Вводит test@example.com' },
            { type: 'info', color: 'green', label: 'Перебивка', action: 'Нажимает Continue / Next / Далее' },
            { type: 'paywall', color: 'red', label: 'Пейволл', action: 'Делает скриншот → остановка' },
            { type: 'popup', color: 'yellow', label: 'Попапы / Cookie', action: 'Закрывает и продолжает' },
          ].map(({ type, color, label, action }) => (
            <div key={type} className="bg-gray-800 border border-gray-700 rounded-xl p-3">
              <div className={`text-xs font-bold text-${color}-400 mb-1 uppercase tracking-wide`}>{label}</div>
              <div className="text-gray-300 text-xs">{action}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* Структура */}
      <Section title="Структура результатов" icon={FolderOpen}>
        <CodeBlock label="Папка results/">{`results/
├── fitme-expert/          ← по воронке
│   ├── 01_question.png
│   ├── 02_info.png
│   ├── 03_input.png
│   ├── 04_email.png
│   ├── 05_paywall.png
│   └── log.txt
├── madmuscles-com/
│   └── ...
└── _classified/           ← по типу экрана
    ├── question/
    │   └── fitme-expert_01_question.png
    ├── input/
    ├── email/
    ├── paywall/
    ├── info/
    ├── chart/
    ├── checkout/
    └── other/`}</CodeBlock>
      </Section>

      {/* Типы экранов */}
      <Section title="Типы экранов" icon={CheckCircle}>
        <div className="overflow-hidden rounded-xl border border-gray-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-800 border-b border-gray-700">
                <th className="text-left px-4 py-2.5 text-gray-400 font-medium text-xs">Тип</th>
                <th className="text-left px-4 py-2.5 text-gray-400 font-medium text-xs">Что на экране</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['question', 'Вопрос с вариантами ответа'],
                ['info', 'Перебивка: текст + картинка + кнопка Далее'],
                ['input', 'Ввод данных: рост, вес, возраст, имя'],
                ['email', 'Поле для ввода email'],
                ['paywall', '💳 Цены и планы подписки (стоп)'],
                ['chart', 'График прогресса / результата'],
                ['checkout', 'Форма оплаты / карточные данные'],
                ['paywall_plan', 'Выбор тарифного плана'],
                ['other', 'Всё остальное'],
              ].map(([type, desc], i) => (
                <tr key={type} className={`border-b border-gray-800 ${i % 2 === 0 ? 'bg-gray-900/50' : ''}`}>
                  <td className="px-4 py-2.5">
                    <code className="text-indigo-400 text-xs font-mono">{type}</code>
                  </td>
                  <td className="px-4 py-2.5 text-gray-300 text-xs">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* FAQ */}
      <Section title="Частые проблемы" icon={AlertCircle}>
        <div className="space-y-3">
          {[
            {
              q: '"node" не найден',
              a: 'Установите Node.js с nodejs.org (версия LTS)',
            },
            {
              q: 'Ошибка при npx playwright install',
              a: 'Проверьте интернет-соединение. Команда скачивает ~150MB браузера Chromium.',
            },
            {
              q: '"Сервер офлайн" в интерфейсе',
              a: 'Убедитесь что в отдельном терминале запущен: node server/index.js',
            },
            {
              q: 'Порт 3001 занят',
              a: 'Запустите на другом порту: PORT=3002 node server/index.js',
            },
            {
              q: 'Скриншоты не появляются',
              a: 'Проверьте что папка results/ создалась в папке проекта. Также проверьте лог в консоли.',
            },
          ].map(({ q, a }) => (
            <div key={q} className="bg-gray-800 border border-gray-700 rounded-xl p-3">
              <div className="text-yellow-400 text-xs font-semibold mb-1">❓ {q}</div>
              <div className="text-gray-300 text-xs">→ {a}</div>
            </div>
          ))}
        </div>
      </Section>

    </div>
  );
}
