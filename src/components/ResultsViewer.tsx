import { useState, useEffect } from 'react';
import { FolderOpen, Grid3X3, List, RefreshCw, Trash2, ExternalLink } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { StatusBadge } from './StatusBadge';
import type { ScreenResult, ScreenType } from '../types';

const SCREEN_TYPES: ScreenType[] = ['question', 'info', 'input', 'email', 'paywall', 'chart', 'checkout', 'paywall_plan', 'other'];

const TYPE_ICONS: Record<string, string> = {
  question: '❓', info: 'ℹ️', input: '⌨️', email: '✉️',
  paywall: '💳', chart: '📊', checkout: '🛒', paywall_plan: '📦', other: '📄',
};

const TYPE_LABELS: Record<string, string> = {
  question: 'вопрос', info: 'инфо', input: 'ввод', email: 'email',
  paywall: 'пейволл', chart: 'график', checkout: 'оплата', paywall_plan: 'тариф', other: 'другое',
};

function ScreenCard({ result, onClick, selected }: { result: ScreenResult; onClick: () => void; selected: boolean }) {
  const [imgError, setImgError] = useState(false);

  return (
    <button
      onClick={onClick}
      className={`relative rounded-xl overflow-hidden border transition-all text-left ${
        selected ? 'border-indigo-500 shadow-lg shadow-indigo-500/20' : 'border-gray-700 hover:border-gray-600'
      }`}
    >
      {/* Реальный скриншот */}
      <div
        className="w-full overflow-hidden bg-gray-900 flex items-center justify-center"
        style={{ aspectRatio: '390/844', maxHeight: 140 }}
      >
        {!imgError && result.screenshotUrl ? (
          <img
            src={result.screenshotUrl}
            alt={`${result.funnelName} шаг ${result.step}`}
            className="w-full h-full object-cover object-top"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 py-4">
            <div className="text-2xl">{TYPE_ICONS[result.type]}</div>
            <div className="text-gray-600 text-[9px] font-mono">
              {String(result.step).padStart(2, '0')}_{result.type}
            </div>
          </div>
        )}
      </div>

      <div className="p-2 bg-gray-800">
        <div className="flex items-center gap-1 mb-0.5">
          <StatusBadge type={result.type} />
        </div>
        <div className="text-gray-300 text-[10px] truncate font-mono">{result.filename}</div>
        <div className="text-gray-500 text-[9px] truncate">{result.funnelName}</div>
      </div>
    </button>
  );
}

function ScreenPreview({ result }: { result: ScreenResult }) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="w-64 bg-gray-900 border-l border-gray-800 p-4 overflow-y-auto shrink-0 flex flex-col items-center">
      {/* iPhone рамка */}
      <div className="relative mx-auto" style={{ width: 160 }}>
        <div className="absolute inset-0 rounded-[28px] border-4 border-gray-600 bg-gray-900 z-10 pointer-events-none" />
        <div className="absolute top-2 left-1/2 -translate-x-1/2 w-16 h-3 bg-gray-800 rounded-full z-20" />
        <div
          className="rounded-[24px] overflow-hidden bg-gray-800"
          style={{ width: 160, height: 346 }}
        >
          {!imgError && result.screenshotUrl ? (
            <img
              src={result.screenshotUrl}
              alt={`шаг ${result.step}`}
              className="w-full h-full object-cover object-top"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-gray-600">
              <div className="text-3xl">{TYPE_ICONS[result.type]}</div>
              <div className="text-xs">{result.type}</div>
            </div>
          )}
        </div>
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-12 h-1 bg-gray-600 rounded-full z-20" />
      </div>

      <div className="mt-4 w-full space-y-2">
        <div className="text-gray-400 text-xs font-medium">Детали</div>
        {[
          { label: 'Тип', value: <StatusBadge type={result.type} /> },
          { label: 'Шаг', value: <span className="text-gray-300 text-xs">#{result.step}</span> },
          { label: 'Воронка', value: <span className="text-gray-300 text-xs truncate max-w-24">{result.funnelName}</span> },
          { label: 'Файл', value: <span className="text-gray-300 text-xs font-mono truncate max-w-24">{result.filename}</span> },
        ].map(({ label, value }) => (
          <div key={label} className="flex items-center justify-between gap-2">
            <span className="text-gray-500 text-xs shrink-0">{label}</span>
            {value}
          </div>
        ))}

        <div className="pt-2 border-t border-gray-800">
          <div className="text-gray-500 text-[10px] mb-1">Путь сохранения</div>
          <div className="text-gray-400 text-[10px] font-mono bg-gray-800 rounded px-2 py-1.5 leading-relaxed break-all">
            results/{result.funnelName}/{result.filename}
          </div>
        </div>

        {result.screenshotUrl && !imgError && (
          <a
            href={result.screenshotUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 bg-indigo-700 hover:bg-indigo-600 text-white text-xs rounded-lg px-3 py-2 transition-colors mt-2"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Открыть скриншот
          </a>
        )}
      </div>
    </div>
  );
}

export function ResultsViewer() {
  const { results, loadResults, clearResults, isRunning } = useAppStore();
  const [viewMode, setViewMode] = useState<'by-funnel' | 'by-type'>('by-funnel');
  const [listMode, setListMode] = useState<'grid' | 'list'>('grid');
  const [selectedType, setSelectedType] = useState<ScreenType | 'all'>('all');
  const [selectedFunnel, setSelectedFunnel] = useState<string | 'all'>('all');
  const [selectedResult, setSelectedResult] = useState<ScreenResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadResults();
  }, []);

  // Автообновление во время работы
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => loadResults(), 2000);
    return () => clearInterval(interval);
  }, [isRunning]);

  const handleRefresh = async () => {
    setLoading(true);
    await loadResults();
    setLoading(false);
  };

  const handleClear = async () => {
    if (!confirm('Удалить все результаты?')) return;
    await clearResults();
    setSelectedResult(null);
  };

  if (results.length === 0) {
    return (
      <div className="p-4 flex flex-col items-center justify-center h-96 text-center">
        <FolderOpen className="w-12 h-12 text-gray-600 mb-4" />
        <h3 className="text-gray-300 font-semibold text-lg mb-2">Результатов пока нет</h3>
        <p className="text-gray-500 text-sm max-w-xs mb-4">
          Перейдите на вкладку <strong className="text-gray-300">Запуск</strong> и нажмите{' '}
          <strong className="text-gray-300">Запустить сканирование</strong>
        </p>
        <button
          onClick={handleRefresh}
          disabled={loading}
          className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg px-4 py-2 text-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Обновить
        </button>
      </div>
    );
  }

  const funnels = [...new Set(results.map((r) => r.funnelName))];
  const typeCounts = SCREEN_TYPES.reduce<Record<string, number>>((acc, t) => {
    acc[t] = results.filter((r) => r.type === t).length;
    return acc;
  }, {});

  const filtered = results.filter((r) => {
    const typeOk = selectedType === 'all' || r.type === selectedType;
    const funnelOk = selectedFunnel === 'all' || r.funnelName === selectedFunnel;
    return typeOk && funnelOk;
  });

  const grouped = viewMode === 'by-funnel'
    ? Object.fromEntries(
        funnels.map((fn) => [fn, filtered.filter((r) => r.funnelName === fn)])
      )
    : Object.fromEntries(
        SCREEN_TYPES
          .filter((t) => filtered.some((r) => r.type === t))
          .map((t) => [t, filtered.filter((r) => r.type === t)])
      );

  const statsRow = [
    { label: 'Всего экранов', value: results.length },
    { label: 'Воронок', value: funnels.length },
    { label: 'Типов найдено', value: SCREEN_TYPES.filter((t) => typeCounts[t] > 0).length },
    { label: 'Пейволлов', value: typeCounts['paywall'] || 0 },
  ];

  return (
    <div className="flex" style={{ height: 'calc(100vh - 60px)' }}>
      {/* Левая панель */}
      <div className="w-56 bg-gray-900 border-r border-gray-800 flex flex-col overflow-hidden shrink-0">
        <div className="p-3 border-b border-gray-800 overflow-y-auto flex-1">
          <div className="text-gray-400 text-xs font-medium mb-2">📁 results/</div>

          {/* По воронкам */}
          <div className="mb-3">
            <div className="text-gray-500 text-[10px] uppercase tracking-wide mb-1">По воронкам</div>
            <button
              onClick={() => { setSelectedFunnel('all'); setSelectedType('all'); setViewMode('by-funnel'); }}
              className={`w-full text-left px-2 py-1 rounded text-xs transition-colors ${
                selectedFunnel === 'all' && viewMode === 'by-funnel'
                  ? 'bg-indigo-900/50 text-indigo-300'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              📂 Все ({results.length})
            </button>
            {funnels.map((fn) => (
              <button
                key={fn}
                onClick={() => { setSelectedFunnel(fn); setViewMode('by-funnel'); setSelectedType('all'); }}
                className={`w-full text-left px-2 py-1 rounded text-xs transition-colors truncate ${
                  selectedFunnel === fn && viewMode === 'by-funnel'
                    ? 'bg-indigo-900/50 text-indigo-300'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                📁 {fn} ({results.filter((r) => r.funnelName === fn).length})
              </button>
            ))}
          </div>

          {/* По типам */}
          <div>
            <div className="text-gray-500 text-[10px] uppercase tracking-wide mb-1">_classified/</div>
            {SCREEN_TYPES.map((t) =>
              typeCounts[t] > 0 ? (
                <button
                  key={t}
                  onClick={() => { setSelectedType(t); setViewMode('by-type'); setSelectedFunnel('all'); }}
                  className={`w-full text-left px-2 py-1 rounded text-xs transition-colors ${
                    selectedType === t && viewMode === 'by-type'
                      ? 'bg-indigo-900/50 text-indigo-300'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {TYPE_ICONS[t]} {TYPE_LABELS[t]}/ ({typeCounts[t]})
                </button>
              ) : null
            )}
          </div>
        </div>

        {/* Статистика */}
        <div className="p-3 border-t border-gray-800">
          {statsRow.map((s) => (
            <div key={s.label} className="flex items-center justify-between py-0.5">
              <span className="text-gray-500 text-[10px]">{s.label}</span>
              <span className="text-gray-300 text-[10px] font-bold">{s.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Основной контент */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Тулбар */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-gray-900 border-b border-gray-800">
          <span className="text-gray-400 text-xs font-mono">
            {filtered.length} скриншотов
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="p-1.5 rounded text-gray-500 hover:text-white transition-colors"
              title="Обновить"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleClear}
              className="p-1.5 rounded text-gray-500 hover:text-red-400 transition-colors"
              title="Очистить результаты"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-gray-700" />
            <button
              onClick={() => setListMode('grid')}
              className={`p-1.5 rounded transition-colors ${listMode === 'grid' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-white'}`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setListMode('list')}
              className={`p-1.5 rounded transition-colors ${listMode === 'list' ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-white'}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Список */}
          <div className="flex-1 overflow-y-auto p-3">
            {Object.entries(grouped).map(([groupKey, groupResults]) => (
              <div key={groupKey} className="mb-5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-gray-300 text-sm font-semibold">
                    {viewMode === 'by-type' ? (
                      <>{TYPE_ICONS[groupKey]} {TYPE_LABELS[groupKey]}/</>
                    ) : (
                      <>📁 {groupKey}</>
                    )}
                  </span>
                  <span className="text-gray-500 text-xs">{groupResults.length} экранов</span>
                </div>

                {listMode === 'grid' ? (
                  <div className="grid grid-cols-4 gap-2 xl:grid-cols-5">
                    {groupResults.map((r) => (
                      <ScreenCard
                        key={r.id}
                        result={r}
                        onClick={() => setSelectedResult(r === selectedResult ? null : r)}
                        selected={selectedResult?.id === r.id}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {groupResults.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => setSelectedResult(r === selectedResult ? null : r)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-all ${
                          selectedResult?.id === r.id
                            ? 'border-indigo-500 bg-indigo-900/20'
                            : 'border-gray-700 bg-gray-800 hover:border-gray-600'
                        }`}
                      >
                        {/* Миниатюра скриншота */}
                        <div className="w-10 h-10 rounded overflow-hidden bg-gray-700 shrink-0">
                          <img
                            src={r.screenshotUrl}
                            alt=""
                            className="w-full h-full object-cover object-top"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <StatusBadge type={r.type} />
                            <span className="text-gray-300 text-xs font-mono">{r.filename}</span>
                          </div>
                          <div className="text-gray-500 text-[10px] mt-0.5">{r.funnelName}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {Object.keys(grouped).length === 0 && (
              <div className="text-center py-12 text-gray-500">
                <p>Нет результатов по данному фильтру</p>
              </div>
            )}
          </div>

          {/* Предпросмотр */}
          {selectedResult && (
            <ScreenPreview result={selectedResult} />
          )}
        </div>
      </div>
    </div>
  );
}
