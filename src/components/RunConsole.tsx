import { useRef, useEffect, useState } from 'react';
import { Play, Square, RotateCcw, Terminal, Wifi, WifiOff, AlertCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function RunConsole() {
  const {
    funnels, logs, isRunning, runProgress,
    results, startRun, stopRun, resetRun,
    wsConnected, serverOnline, connectWS, checkServer,
  } = useAppStore();
  const logsEndRef = useRef<HTMLDivElement>(null);
  const [checking, setChecking] = useState(false);

  const enabledFunnels = funnels.filter((f) => f.enabled);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Проверяем сервер и подключаем WS при монтировании
  useEffect(() => {
    checkServer();
    connectWS();
    const interval = setInterval(() => checkServer(), 5000);
    return () => clearInterval(interval);
  }, []);

  const handleCheckServer = async () => {
    setChecking(true);
    await checkServer();
    connectWS();
    setTimeout(() => setChecking(false), 1000);
  };

  const logColors: Record<string, string> = {
    info: 'text-green-400',
    warn: 'text-yellow-400',
    error: 'text-red-400',
    success: 'text-cyan-400',
  };

  return (
    <div className="p-4 space-y-4">
      {/* Заголовок */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Консоль запуска</h2>
          <p className="text-gray-400 text-sm">
            {enabledFunnels.length}{' '}
            {enabledFunnels.length === 1
              ? 'воронка'
              : enabledFunnels.length >= 2 && enabledFunnels.length <= 4
              ? 'воронки'
              : 'воронок'}{' '}
            в очереди
          </p>
        </div>
        {/* Статус сервера */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleCheckServer}
            disabled={checking}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition-all ${
              serverOnline && wsConnected
                ? 'border-green-700 bg-green-900/30 text-green-300'
                : 'border-red-700 bg-red-900/30 text-red-300'
            }`}
          >
            {serverOnline && wsConnected ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            {checking
              ? 'Проверка...'
              : serverOnline && wsConnected
              ? 'Сервер онлайн'
              : 'Сервер офлайн'}
          </button>
        </div>
      </div>

      {/* Предупреждение если сервер офлайн */}
      {!serverOnline && (
        <div className="bg-red-900/20 border border-red-700/50 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-red-300 font-semibold text-sm mb-1">Сервер не запущен</div>
              <p className="text-red-400/80 text-xs mb-2">
                Для запуска реального сканирования необходимо запустить backend сервер:
              </p>
              <div className="bg-gray-900 rounded-lg px-3 py-2 font-mono text-xs text-green-400">
                <span className="text-gray-500">$ </span>
                node server/index.js
              </div>
              <p className="text-red-400/60 text-xs mt-2">
                После запуска нажмите «Проверить подключение»
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Карточки воронок */}
      <div className="grid grid-cols-3 gap-2">
        {enabledFunnels.map((funnel) => (
          <div
            key={funnel.id}
            className={`rounded-xl border p-3 transition-all ${
              funnel.status === 'running'
                ? 'border-yellow-600 bg-yellow-900/20'
                : funnel.status === 'done'
                ? 'border-green-700 bg-green-900/20'
                : funnel.status === 'error'
                ? 'border-red-700 bg-red-900/20'
                : 'border-gray-700 bg-gray-800'
            }`}
          >
            <div className="text-white text-xs font-medium truncate">{funnel.name}</div>
            <div
              className={`text-xs mt-1 font-semibold ${
                funnel.status === 'running'
                  ? 'text-yellow-400'
                  : funnel.status === 'done'
                  ? 'text-green-400'
                  : funnel.status === 'error'
                  ? 'text-red-400'
                  : 'text-gray-500'
              }`}
            >
              {funnel.status === 'running'
                ? '⟳ обработка...'
                : funnel.status === 'done'
                ? `✓ ${funnel.steps} экранов`
                : funnel.status === 'error'
                ? '✗ ошибка'
                : '○ ожидание'}
            </div>
          </div>
        ))}
      </div>

      {/* Прогресс */}
      {(isRunning || runProgress > 0) && (
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-300 text-sm font-medium">Прогресс</span>
            <span className="text-indigo-400 text-sm font-bold">{runProgress}%</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div
              className="bg-indigo-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${runProgress}%` }}
            />
          </div>
          {runProgress >= 100 && !isRunning && (
            <p className="text-green-400 text-xs mt-2">
              ✅ Готово! Захвачено {results.length} скриншотов.
            </p>
          )}
        </div>
      )}

      {/* Кнопки */}
      <div className="flex gap-2">
        {!isRunning ? (
          <button
            onClick={() => startRun()}
            disabled={enabledFunnels.length === 0 || !serverOnline}
            className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white rounded-xl px-4 py-3 font-semibold text-sm transition-colors"
          >
            <Play className="w-4 h-4" />
            {serverOnline ? 'Запустить сканирование' : 'Сервер не запущен'}
          </button>
        ) : (
          <button
            onClick={() => stopRun()}
            className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white rounded-xl px-4 py-3 font-semibold text-sm transition-colors"
          >
            <Square className="w-4 h-4" />
            Остановить
          </button>
        )}
        <button
          onClick={resetRun}
          disabled={isRunning}
          className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl px-4 py-3 text-sm transition-colors"
          title="Сбросить"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Команда запуска сервера */}
      <div className="bg-gray-900 border border-gray-700 rounded-xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-800 border-b border-gray-700">
          <Terminal className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-gray-400 text-xs font-medium">Запуск backend сервера</span>
        </div>
        <div className="px-4 py-3 space-y-1.5 font-mono text-sm">
          <div className="text-gray-400 text-xs mb-1">1. Установить браузер Playwright (один раз):</div>
          <div className="text-green-400">
            <span className="text-gray-500">$ </span>npx playwright install chromium
          </div>
          <div className="text-gray-400 text-xs mt-2 mb-1">2. Запустить сервер:</div>
          <div className="text-green-400">
            <span className="text-gray-500">$ </span>node server/index.js
          </div>
        </div>
      </div>

      {/* Лог-консоль */}
      <div className="bg-gray-900 border border-gray-700 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-gray-800 border-b border-gray-700">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
              <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
            </div>
            <span className="text-gray-400 text-xs font-medium">Вывод консоли</span>
            {isRunning && (
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            )}
          </div>
          <span className="text-gray-500 text-xs">{logs.length} строк</span>
        </div>
        <div className="p-3 font-mono text-xs h-64 overflow-y-auto space-y-0.5">
          {logs.length === 0 ? (
            <div className="text-gray-600 italic">
              {serverOnline
                ? 'Нажмите «Запустить сканирование» для начала...'
                : 'Запустите сервер: node server/index.js'}
            </div>
          ) : (
            logs.map((log, i) => (
              <div key={i} className="flex gap-2">
                <span className="text-gray-600 shrink-0">{log.ts}</span>
                <span className={logColors[log.level] ?? 'text-gray-400'}>{log.message}</span>
              </div>
            ))
          )}
          <div ref={logsEndRef} />
        </div>
      </div>
    </div>
  );
}
