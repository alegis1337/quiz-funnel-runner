import { Zap } from 'lucide-react';
import type { Tab } from '../types';
import { useAppStore } from '../store/useAppStore';

const TABS: { id: Tab; label: string }[] = [
  { id: 'funnels', label: 'Воронки' },
  { id: 'config', label: 'Настройки' },
  { id: 'run', label: 'Запуск' },
  { id: 'results', label: 'Результаты' },
];

export function Header() {
  const { tab, setTab, isRunning, results } = useAppStore();

  return (
    <header className="bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center gap-4">
      <div className="flex items-center gap-2 mr-2">
        <div className="bg-indigo-600 p-1.5 rounded-lg">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <div>
          <h1 className="text-white font-bold text-sm leading-none">Quiz Funnel Runner</h1>
          <p className="text-gray-400 text-xs mt-0.5">Инструмент анализа воронок</p>
        </div>
      </div>

      <nav className="flex gap-1 flex-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t.id
                ? 'bg-indigo-600 text-white'
                : 'text-gray-400 hover:text-white hover:bg-gray-800'
            }`}
          >
            {t.label}
            {t.id === 'results' && results.length > 0 && (
              <span className="ml-1.5 bg-indigo-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                {results.length}
              </span>
            )}
          </button>
        ))}
      </nav>

      {isRunning && (
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          <span className="text-green-400 text-xs font-medium">Выполняется</span>
        </div>
      )}
    </header>
  );
}
