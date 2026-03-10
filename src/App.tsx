import { useState, useEffect, useRef, useCallback } from 'react';

const VERSION = "4.1";

interface LogEntry {
  time: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
  id: number;
}

interface Screenshot {
  step: number;
  type: string;
  funnelId: string;
  path: string;
  base64?: string;
}

interface ApiStatus {
  hasKey: boolean;
  valid: boolean;
  apiUrl?: string;
  apiModel?: string;
}

interface FunnelResult {
  id: string;
  screenshots: { filename: string; step: number; type: string; base64: string; path: string }[];
}

const DEFAULT_FUNNELS = [
  'https://quiz.fitme.expert/intro-111',
  'https://madmuscles.com/funnel/default-uni-soft-new/step-one',
  'https://dance-bit.com/welcomeBellyRef',
];

const TYPE_META: Record<string, { color: string; bg: string; icon: string; label: string }> = {
  question: { color: '#3b82f6', bg: '#eff6ff', icon: '❓', label: 'Вопрос' },
  info:      { color: '#8b5cf6', bg: '#f5f3ff', icon: 'ℹ️',  label: 'Инфо' },
  input:     { color: '#f59e0b', bg: '#fffbeb', icon: '✏️',  label: 'Ввод' },
  email:     { color: '#06b6d4', bg: '#ecfeff', icon: '📧',  label: 'Email' },
  paywall:   { color: '#ef4444', bg: '#fef2f2', icon: '💰',  label: 'Пейволл' },
  checkout:  { color: '#ef4444', bg: '#fef2f2', icon: '💳',  label: 'Чекаут' },
  consent:   { color: '#f97316', bg: '#fff7ed', icon: '✅',  label: 'Согласие' },
  chart:     { color: '#22c55e', bg: '#f0fdf4', icon: '📊',  label: 'График' },
  loading:   { color: '#94a3b8', bg: '#f8fafc', icon: '⏳',  label: 'Загрузка' },
  other:     { color: '#64748b', bg: '#f8fafc', icon: '📄',  label: 'Другое' },
};

const getTypeMeta = (t: string) => TYPE_META[t] || TYPE_META.other;

let logId = 0;

export default function App() {
  const [tab, setTab]                   = useState<'run' | 'results' | 'settings'>('run');
  const [funnels, setFunnels]           = useState<string[]>(DEFAULT_FUNNELS);
  const [logs, setLogs]                 = useState<LogEntry[]>([]);
  const [screenshots, setScreenshots]   = useState<Screenshot[]>([]);
  const [isRunning, setIsRunning]           = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [apiKey, setApiKey]                 = useState('');
  const [resultsDir, setResultsDir]         = useState('');
  const [results, setResults]               = useState<FunnelResult[]>([]);
  const [selectedImg, setSelectedImg]       = useState<Screenshot | null>(null);
  const [newFunnel, setNewFunnel]           = useState('');
  const [savingKey, setSavingKey]           = useState(false);
  const [apiUrlInput, setApiUrlInput]       = useState('https://polza.ai/api/v1/chat/completions');
  const [apiModelInput, setApiModelInput]   = useState('deepseek/deepseek-chat-v3-0324');
  const [progress, setProgress]         = useState<{ current: number; total: number } | null>(null);
  const [copyDone, setCopyDone]         = useState(false);
  const [defaults, setDefaults]         = useState({
    name: 'John', email: 'john.testuser2024@gmail.com',
    age: '28', height: '175', weight: '75', goalWeight: '68',
    birthDate: '1997-06-15', gender: 'male',
  });

  const logsEndRef = useRef<HTMLDivElement>(null);
  const screenshotsRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);
  const api = (window as any).electronAPI;

  useEffect(() => {
    api?.getDefaultResultsDir().then((d: string) => setResultsDir(d));
    api?.checkApi().then((s: ApiStatus) => setApiStatus(s));
    api?.getApiConfig?.().then((cfg: { apiUrl?: string; apiModel?: string }) => {
      if (cfg?.apiUrl) setApiUrlInput(cfg.apiUrl);
      if (cfg?.apiModel) setApiModelInput(cfg.apiModel);
    });

    const unsubs = [
      api?.onLog((data: { level: string; message: string; time: string; timestamp: string }) => {
        setLogs(prev => [...prev, {
          level: data.level as LogEntry['level'],
          message: data.message,
          time: data.time || data.timestamp || new Date().toLocaleTimeString(),
          id: ++logId,
        }]);
        const m = data.message.match(/\[FUNNEL (\d+)\/(\d+)\]/);
        if (m) setProgress({ current: parseInt(m[1]), total: parseInt(m[2]) });
      }),
      api?.onScreenshot((data: any) => {
        setScreenshots(prev => [...prev, {
          step: data.step,
          type: data.type || data.screen_type || 'other',
          funnelId: data.funnelId || data.funnel_id || '',
          path: data.path || '',
          base64: data.base64 || data.data || '',
        }]);
      }),
      api?.onScanFinished(() => {
        setIsRunning(false);
        setProgress(null);
      }),
      api?.onApiStatus((s: ApiStatus) => setApiStatus(s)),
    ];

    return () => unsubs.forEach(u => u?.());
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Auto-scroll screenshots
  const handleScreenshotsScroll = useCallback(() => {
    const el = screenshotsRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    autoScrollRef.current = atBottom;
  }, []);

  useEffect(() => {
    if (autoScrollRef.current && screenshotsRef.current) {
      screenshotsRef.current.scrollTo({ top: screenshotsRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [screenshots.length]);

  const startScan = async () => {
    setIsRunning(true);
    setLogs([]);
    setScreenshots([]);
    setProgress(null);
    const result = await api?.startScan({ funnels, useAI: true, resultsDir, defaults });
    if (!result?.success) {
      setLogs([{ level: 'error', message: result?.error || 'Ошибка запуска', time: '', id: ++logId }]);
      setIsRunning(false);
    }
  };

  const stopScan = () => api?.stopScan();

  const startSingleFunnel = async (url: string) => {
    setIsRunning(true);
    setLogs([]);
    setScreenshots([]);
    setProgress(null);
    const result = await api?.startScan({ funnels: [url], useAI: true, resultsDir, defaults });
    if (!result?.success) {
      setLogs([{ level: 'error', message: result?.error || 'Ошибка запуска', time: '', id: ++logId }]);
      setIsRunning(false);
    }
  };

  const loadResults = async () => {
    const data = await api?.getResults(resultsDir);
    if (data?.funnels) setResults(data.funnels);
    setTab('results');
  };

  const clearAllResults = async () => {
    if (!window.confirm('Вы уверены, что хотите удалить ВСЕ скриншоты и результаты?\n\nЭто действие необратимо!')) return;
    if (!window.confirm('Последнее предупреждение: все результаты сканирования будут удалены безвозвратно. Продолжить?')) return;
    await api?.clearResults(resultsDir);
    setResults([]);
  };

  const copyLogs = () => {
    const text = logs.map(l => `[${l.time}][${l.level}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    });
  };

  const addFunnel = () => {
    const t = newFunnel.trim();
    if (t && !funnels.includes(t)) {
      setFunnels(p => [...p, t]);
      setNewFunnel('');
    }
  };

  const openLink = (url: string) => {
    api?.openExternal(url);
  };

  // ── All screenshots for navigation ──────────────────────────────────────
  const allScreenshots = [
    ...screenshots,
    ...results.flatMap(r => r.screenshots.map(s => ({ ...s, funnelId: r.id }))),
  ] as Screenshot[];

  const navImg = (dir: 1 | -1) => {
    if (!selectedImg) return;
    const idx = allScreenshots.findIndex(
      s => s.step === selectedImg.step && s.funnelId === selectedImg.funnelId
    );
    const next = allScreenshots[idx + dir];
    if (next) setSelectedImg(next);
  };

  return (
    <div style={{ fontFamily: "'Inter', 'Segoe UI', sans-serif" }}
      className="h-screen flex flex-col bg-[#f0f7ff] text-[#1e293b] overflow-hidden select-none">

      {/* ── HEADER ── */}
      <header className="flex items-center justify-between px-5 py-2 bg-white border-b border-[#e2e8f0] shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shadow-md"
            style={{ background: 'linear-gradient(135deg, #3b82f6, #2563eb)' }}>
            🔍
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#334155] leading-tight tracking-tight">
              Quiz Funnel Runner
            </h1>
            <p className="text-[10px] text-[#64748b] font-medium">
              v{VERSION} · AI + Playwright
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isRunning && progress && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-full text-xs text-blue-700 font-medium">
              <span className="animate-pulse text-blue-500">●</span>
              Воронка {progress.current}/{progress.total}
            </div>
          )}

          <ApiBadge status={apiStatus} />

          {/* Tabs */}
          <div className="flex gap-0.5 bg-[#f1f5f9] rounded-xl p-0.5 border border-[#e2e8f0]">
            {(['run', 'results', 'settings'] as const).map(t => (
              <button key={t}
                onClick={() => t === 'results' ? loadResults() : setTab(t)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={tab === t ? {
                  background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                  color: '#fff',
                  boxShadow: '0 2px 8px rgba(59,130,246,0.4)',
                } : {
                  color: '#475569',
                  background: 'transparent',
                }}>
                {t === 'run' ? '▶ Запуск' : t === 'results' ? '📁 Результаты' : '⚙ Настройки'}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── MAIN ── */}
      <div className="flex-1 overflow-hidden">

        {/* ══ RUN TAB ══ */}
        {tab === 'run' && (
          <div className="h-full flex">

            {/* LEFT: Control */}
            <div className="w-64 shrink-0 flex flex-col bg-white border-r border-[#e2e8f0]">

              {/* Funnels */}
              <div className="p-3 border-b border-[#e2e8f0]">
                <h2 className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest mb-2">
                  Воронки ({funnels.length})
                </h2>
                <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                  {funnels.map((url, i) => (
                    <div key={i} className="flex items-center gap-1 group">
                      <div className="w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>
                        {i + 1}
                      </div>
                      <button
                        onClick={() => openLink(url)}
                        className="flex-1 text-[10px] text-blue-600 hover:text-blue-800 bg-[#f1f5f9] rounded-lg px-2 py-1 truncate border border-[#e2e8f0] font-medium text-left hover:underline cursor-pointer"
                        title={url}>
                        {url.replace(/https?:\/\//, '')}
                      </button>
                      <button
                        onClick={() => startSingleFunnel(url)}
                        disabled={isRunning}
                        className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-md flex items-center justify-center text-[9px] text-white shrink-0 transition-opacity disabled:opacity-30"
                        style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)' }}
                        title="Запустить эту воронку">
                        ▶
                      </button>
                      <button onClick={() => setFunnels(p => p.filter((_, j) => j !== i))}
                        className="opacity-0 group-hover:opacity-100 text-[#ef4444] text-xs px-1 shrink-0 transition-opacity">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-1">
                  <input value={newFunnel} onChange={e => setNewFunnel(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addFunnel()}
                    placeholder="https://..."
                    className="flex-1 text-[10px] bg-[#f1f5f9] border border-[#e2e8f0] rounded-lg px-2 py-1.5 text-[#334155] placeholder-[#94a3b8] outline-none focus:border-blue-400 font-medium" />
                  <button onClick={addFunnel}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-white shadow-sm transition-all hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>+</button>
                </div>
              </div>

              {/* Defaults — editable */}
              <div className="p-3 border-b border-[#e2e8f0] overflow-y-auto">
                <h2 className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest mb-2">Данные форм</h2>
                <div className="space-y-1 text-[10px]">
                  {([
                    ['name',       'Имя',        'John'],
                    ['email',      'Email',      'test@email.com'],
                    ['age',        'Возраст',    '28'],
                    ['height',     'Рост (см)',  '175'],
                    ['weight',     'Вес (кг)',   '75'],
                    ['goalWeight', 'Цель (кг)',  '68'],
                    ['birthDate',  'Дата рожд.', '1997-06-15'],
                    ['gender',     'Пол',        'male'],
                  ] as const).map(([key, label, ph]) => (
                    <div key={key} className="flex items-center gap-1.5">
                      <span className="text-[#64748b] w-16 shrink-0 font-medium truncate" title={label}>{label}:</span>
                      <input
                        value={defaults[key as keyof typeof defaults]}
                        onChange={e => setDefaults(d => ({ ...d, [key]: e.target.value }))}
                        placeholder={ph}
                        disabled={isRunning}
                        className="flex-1 bg-[#f1f5f9] border border-[#e2e8f0] rounded-md px-1.5 py-0.5 text-[10px] text-[#334155] font-mono outline-none focus:border-blue-400 disabled:opacity-50" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Run */}
              <div className="p-3 mt-auto">
                {isRunning ? (
                  <button onClick={stopScan}
                    className="w-full py-2.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 shadow-md transition-all hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg,#ef4444,#dc2626)' }}>
                    <span className="animate-spin">⟳</span> Остановить
                  </button>
                ) : (
                  <button onClick={startScan} disabled={funnels.length === 0}
                    className="w-full py-2.5 rounded-xl font-bold text-white text-sm shadow-lg transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>
                    ▶ Запустить сканирование
                  </button>
                )}
                <p className="text-center text-[10px] text-[#64748b] mt-1.5 font-medium">
                  {funnels.length} воронок в очереди
                </p>
              </div>
            </div>

            {/* CENTER: Live Screenshots */}
            <div className="flex-1 flex flex-col overflow-hidden border-r border-[#e2e8f0]">
              <div className="px-3 py-2 bg-white border-b border-[#e2e8f0] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest">
                    Live скриншоты
                  </h2>
                  {screenshots.length > 0 && (
                    <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-full border border-blue-200 font-semibold">
                      {screenshots.length}
                    </span>
                  )}
                </div>
                {screenshots.length > 0 && (
                  <button onClick={() => setScreenshots([])}
                    className="text-[10px] text-[#64748b] hover:text-[#334155] font-medium">
                    Очистить
                  </button>
                )}
              </div>

              <div ref={screenshotsRef} onScroll={handleScreenshotsScroll}
                className="flex-1 overflow-y-auto p-2.5">
                {screenshots.length === 0 ? (
                  <div className="h-full flex items-center justify-center">
                    <div className="text-center text-[#94a3b8]">
                      {isRunning ? (
                        <>
                          <div className="text-5xl mb-3 animate-pulse">🔍</div>
                          <p className="text-sm font-semibold text-[#64748b]">Сканирование...</p>
                          <p className="text-xs mt-1 text-[#94a3b8]">Скриншоты появятся здесь</p>
                        </>
                      ) : (
                        <>
                          <div className="text-5xl mb-3">📸</div>
                          <p className="text-sm font-semibold text-[#64748b]">Нет скриншотов</p>
                          <p className="text-xs mt-1">Нажмите «Запустить сканирование»</p>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {screenshots.map((s, i) => {
                      const meta = getTypeMeta(s.type);
                      return (
                        <div key={i} onClick={() => setSelectedImg(s)}
                          className="cursor-pointer rounded-xl overflow-hidden border border-[#e2e8f0] hover:border-blue-400 transition-all shadow-sm hover:shadow-md bg-white group">
                          <div className="relative">
                            {s.base64 ? (
                              <img src={`data:image/png;base64,${s.base64}`}
                                alt={`Step ${s.step}`}
                                className="w-full object-cover object-top"
                                style={{ maxHeight: '150px' }} />
                            ) : (
                              <div className="h-28 flex items-center justify-center text-3xl"
                                style={{ background: meta.bg }}>{meta.icon}</div>
                            )}
                            <div className="absolute top-1.5 left-1.5 bg-black/60 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md backdrop-blur-sm">
                              #{s.step}
                            </div>
                          </div>
                          <div className="px-1.5 py-1 flex items-center justify-between gap-1 bg-white">
                            <span className="text-[9px] text-[#64748b] truncate font-medium">
                              {(s.funnelId || '').split('-').slice(0, 2).join('-')}
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md font-semibold shrink-0"
                              style={{ background: meta.bg, color: meta.color }}>
                              {meta.icon} {meta.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {isRunning && (
                      <div className="rounded-xl border-2 border-dashed border-[#e2e8f0] flex items-center justify-center bg-[#f8fafc]"
                        style={{ minHeight: '120px' }}>
                        <div className="text-center text-[#94a3b8]">
                          <div className="text-2xl animate-pulse mb-1">📷</div>
                          <p className="text-[9px] font-medium">следующий...</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Logs */}
            <div className="w-80 shrink-0 flex flex-col bg-[#0f172a]">
              <div className="px-3 py-2 border-b border-[#1e293b] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[10px] font-bold text-[#3b82f6] uppercase tracking-widest">Логи</h2>
                  <span className="text-[10px] bg-[#1e293b] text-[#3b82f6] px-1.5 py-0.5 rounded-full font-semibold">
                    {logs.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={copyLogs}
                    className="text-[10px] px-2 py-0.5 rounded-md border font-semibold transition-all"
                    style={copyDone ? { borderColor: '#22c55e', color: '#22c55e' } : { borderColor: '#1e293b', color: '#3b82f6' }}>
                    {copyDone ? '✓ Скопировано' : '⎘ Копировать'}
                  </button>
                  <button onClick={() => setLogs([])}
                    className="text-[10px] text-[#475569] hover:text-[#3b82f6] font-bold">✕</button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-px font-mono text-[10px] leading-relaxed">
                {logs.length === 0 && (
                  <div className="text-[#334155] text-center py-10 text-xs font-medium">
                    Логи появятся после запуска
                  </div>
                )}
                {logs.map(l => {
                  const isChosen   = l.message.includes('>>> SELECTED:') || l.message.includes('>>> CHOSEN:') || l.message.includes('>>> FILLED:');
                  const isDecision = l.message.includes('AI chose') || l.message.includes('Heuristic chose') || l.message.includes('Decision:');
                  return (
                    <div key={l.id}
                      className="px-1.5 py-px rounded select-text cursor-text"
                      style={{
                        color: isChosen   ? '#ffffff'
                             : l.level === 'error'   ? '#f87171'
                             : l.level === 'warn'    ? '#fbbf24'
                             : l.level === 'success' ? '#4ade80'
                             : isDecision            ? '#60a5fa'
                             : '#94a3b8',
                        background: isChosen   ? 'rgba(59,130,246,0.25)'
                                  : isDecision ? 'rgba(59,130,246,0.08)'
                                  : l.level === 'error'   ? 'rgba(239,68,68,0.08)'
                                  : l.level === 'warn'    ? 'rgba(251,191,36,0.06)'
                                  : l.level === 'success' ? 'rgba(74,222,128,0.06)'
                                  : 'transparent',
                        borderLeft: isChosen ? '2px solid #3b82f6' : 'none',
                        fontWeight: isChosen ? '700' : 'normal',
                      }}>
                      {l.time && <span style={{ color: '#475569' }} className="mr-1">[{l.time}]</span>}
                      <span className="break-all whitespace-pre-wrap">{l.message}</span>
                    </div>
                  );
                })}
                <div ref={logsEndRef} />
              </div>
            </div>
          </div>
        )}

        {/* ══ RESULTS TAB ══ */}
        {tab === 'results' && (
          <div className="h-full flex flex-col">
            <div className="px-4 py-3 bg-white border-b border-[#e2e8f0] flex items-center justify-between shrink-0">
              <h2 className="text-sm font-bold text-[#334155]">
                Результаты — {results.length} воронок,&nbsp;
                {results.reduce((a, f) => a + f.screenshots.length, 0)} скриншотов
              </h2>
              <div className="flex gap-2">
                <button onClick={clearAllResults}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg,#ef4444,#dc2626)' }}>
                  🗑 Удалить все
                </button>
                <button onClick={() => api?.openResultsFolder(resultsDir)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>
                  📂 Открыть папку
                </button>
                <button onClick={loadResults}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#f1f5f9] text-[#475569] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-all">
                  🔄 Обновить
                </button>
              </div>
            </div>

            {results.length === 0 ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center text-[#94a3b8]">
                  <div className="text-6xl mb-4">📁</div>
                  <p className="text-lg font-bold text-[#64748b]">Нет результатов</p>
                  <p className="text-sm mt-1 text-[#94a3b8]">Запустите сканирование на вкладке «Запуск»</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4">
                {results.map(funnel => (
                  <div key={funnel.id} className="mb-8">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: '#3b82f6' }} />
                      <h3 className="text-sm font-bold text-[#334155]">{funnel.id}</h3>
                      <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200 font-semibold">
                        {funnel.screenshots.length} скриншотов
                      </span>
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {funnel.screenshots.map((s, i) => {
                        const meta = getTypeMeta(s.type);
                        return (
                          <div key={i}
                            onClick={() => setSelectedImg({ ...s, funnelId: funnel.id })}
                            className="cursor-pointer rounded-lg overflow-hidden border border-[#e2e8f0] hover:border-blue-400 transition-all shadow-sm bg-white">
                            {s.base64 ? (
                              <img src={`data:image/png;base64,${s.base64}`}
                                alt={s.filename}
                                className="w-full object-cover object-top"
                                style={{ maxHeight: '85px' }} />
                            ) : (
                              <div className="h-16 flex items-center justify-center text-xl"
                                style={{ background: meta.bg }}>{meta.icon}</div>
                            )}
                            <div className="py-0.5 px-1 text-center">
                              <span className="text-[8px] font-bold"
                                style={{ color: meta.color }}>{meta.label}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══ SETTINGS TAB ══ */}
        {tab === 'settings' && (
          <div className="h-full overflow-y-auto p-5 bg-[#f0f7ff]">
            <div className="max-w-lg mx-auto space-y-4">

              {/* AI API */}
              <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-sm p-4">
                <h3 className="font-bold text-[#334155] mb-3 text-sm">🧠 AI API (OpenAI-совместимый)</h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full"
                      style={{ background: apiStatus?.valid ? '#22c55e' : apiStatus?.hasKey ? '#f59e0b' : '#ef4444' }} />
                    <span className="text-sm font-semibold text-[#334155]">
                      {apiStatus?.valid ? 'API подключен' : apiStatus?.hasKey ? 'Ключ недействителен' : 'API ключ не установлен'}
                    </span>
                  </div>

                  {/* Presets */}
                  <div>
                    <p className="text-[10px] text-[#64748b] mb-1.5 font-semibold">Быстрая настройка:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        ['Polza.ai', 'https://polza.ai/api/v1/chat/completions', 'deepseek/deepseek-chat-v3-0324'],
                        ['OpenAI', 'https://api.openai.com/v1/chat/completions', 'gpt-4o-mini'],
                        ['OpenRouter', 'https://openrouter.ai/api/v1/chat/completions', 'deepseek/deepseek-chat'],
                        ['Groq', 'https://api.groq.com/openai/v1/chat/completions', 'llama-3.3-70b-versatile'],
                      ] as const).map(([name, url, model]) => (
                        <button key={name}
                          onClick={() => { setApiUrlInput(url); setApiModelInput(model); }}
                          className="px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all hover:border-blue-400"
                          style={apiUrlInput === url
                            ? { background: '#eff6ff', borderColor: '#3b82f6', color: '#2563eb' }
                            : { background: '#f8fafc', borderColor: '#e2e8f0', color: '#64748b' }}>
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* API URL */}
                  <div>
                    <p className="text-[10px] text-[#64748b] mb-1 font-semibold">API URL:</p>
                    <input
                      value={apiUrlInput}
                      onChange={e => setApiUrlInput(e.target.value)}
                      placeholder="https://api.openai.com/v1/chat/completions"
                      className="w-full bg-[#f1f5f9] border border-[#e2e8f0] rounded-lg px-2.5 py-1.5 text-xs text-[#334155] font-mono outline-none focus:border-blue-400" />
                  </div>

                  {/* Model */}
                  <div>
                    <p className="text-[10px] text-[#64748b] mb-1 font-semibold">Модель:</p>
                    <input
                      value={apiModelInput}
                      onChange={e => setApiModelInput(e.target.value)}
                      placeholder="gpt-4o-mini"
                      className="w-full bg-[#f1f5f9] border border-[#e2e8f0] rounded-lg px-2.5 py-1.5 text-xs text-[#334155] font-mono outline-none focus:border-blue-400" />
                  </div>

                  {/* API Key */}
                  <div>
                    <p className="text-[10px] text-[#64748b] mb-1 font-semibold">API ключ:</p>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={e => setApiKey(e.target.value)}
                      placeholder="sk-... / pza_... / gsk_..."
                      className="w-full bg-[#f1f5f9] border border-[#e2e8f0] rounded-lg px-2.5 py-1.5 text-xs text-[#334155] font-mono outline-none focus:border-blue-400" />
                  </div>

                  {/* Save */}
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        setSavingKey(true);
                        const s = await api?.setApiConfig({ apiKey, apiUrl: apiUrlInput, apiModel: apiModelInput });
                        if (s) setApiStatus(s);
                        setSavingKey(false);
                      }}
                      disabled={savingKey || !apiKey.trim()}
                      className="flex-1 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50 transition-all"
                      style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>
                      {savingKey ? 'Проверка...' : 'Сохранить и проверить'}
                    </button>
                    <button onClick={async () => {
                        const s = await api?.checkApi();
                        if (s) setApiStatus(s);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#f1f5f9] text-[#475569] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-all">
                      🔄
                    </button>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                    <p className="text-xs font-bold text-blue-700 mb-1">Поддерживаемые провайдеры:</p>
                    <p className="text-[10px] text-blue-600">Любой OpenAI-совместимый API: Polza.ai, OpenAI, OpenRouter, Groq, Together AI, Mistral, и др.</p>
                  </div>
                </div>
              </div>

              {/* Results dir */}
              <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-sm p-4">
                <h3 className="font-bold text-[#334155] mb-3 text-sm">📂 Папка результатов</h3>
                <input value={resultsDir} onChange={e => setResultsDir(e.target.value)}
                  className="w-full bg-[#f1f5f9] border border-[#e2e8f0] rounded-xl px-3 py-2 text-xs text-[#334155] font-mono outline-none focus:border-blue-400" />
                <button onClick={() => api?.openResultsFolder(resultsDir)}
                  className="mt-2 text-xs text-[#64748b] hover:text-[#334155] font-semibold">
                  📂 Открыть в проводнике
                </button>
              </div>

              {/* Quick start */}
              <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-sm p-4">
                <h3 className="font-bold text-[#334155] mb-3 text-sm">🚀 Быстрый старт</h3>
                <ol className="space-y-1.5 text-xs text-[#475569] font-medium">
                  {['Получите API ключ (Polza.ai, OpenAI, OpenRouter, Groq и др.)',
                    'В настройках выберите провайдера и введите ключ',
                    'Перейдите на вкладку «Запуск»',
                    'Добавьте ссылки на воронки',
                    'Нажмите «Запустить сканирование»'].map((s, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ background: 'linear-gradient(135deg,#3b82f6,#2563eb)' }}>{i + 1}</span>
                      {s}
                    </li>
                  ))}
                </ol>
                <div className="mt-3 bg-[#f1f5f9] rounded-xl p-3 font-mono text-[10px] text-[#475569] space-y-1 border border-[#e2e8f0]">
                  <div>pip install requests playwright</div>
                  <div>playwright install chromium</div>
                </div>
              </div>

              {/* Version */}
              <div className="text-center text-[10px] text-[#94a3b8] font-medium">
                Quiz Funnel Runner v{VERSION} · AI + Playwright
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── IMAGE MODAL ── */}
      {selectedImg && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedImg(null)}>
          <div className="relative" onClick={e => e.stopPropagation()}>

            {/* iPhone frame */}
            <div className="relative rounded-[44px] shadow-2xl border-2 border-[#4a4a4a]"
              style={{ background: '#1a1a1a', width: '290px', padding: '14px' }}>
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-20 h-5 bg-black rounded-full z-10" />
              <div className="absolute -left-1 top-24 w-1 h-8 bg-[#2a2a2a] rounded-l" />
              <div className="absolute -left-1 top-36 w-1 h-12 bg-[#2a2a2a] rounded-l" />
              <div className="absolute -left-1 top-52 w-1 h-12 bg-[#2a2a2a] rounded-l" />
              <div className="absolute -right-1 top-36 w-1 h-16 bg-[#2a2a2a] rounded-r" />

              <div className="rounded-[32px] overflow-hidden bg-black" style={{ height: '520px' }}>
                {selectedImg.base64 ? (
                  <img src={`data:image/png;base64,${selectedImg.base64}`}
                    alt={`Step ${selectedImg.step}`}
                    className="w-full h-full object-cover object-top" />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-600 text-sm">
                    Нет изображения
                  </div>
                )}
              </div>

              <div className="mt-2 flex justify-center">
                <div className="w-20 h-1 bg-[#3a3a3a] rounded-full" />
              </div>
            </div>

            {/* Info */}
            <div className="mt-3 text-center">
              {(() => {
                const meta = getTypeMeta(selectedImg.type);
                return (
                  <span className="inline-block px-3 py-1 rounded-full text-xs font-bold"
                    style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.color}40` }}>
                    {meta.icon} {meta.label}
                  </span>
                );
              })()}
              <p className="text-[10px] text-gray-500 mt-1 font-medium">
                Шаг {selectedImg.step} · {selectedImg.funnelId}
              </p>
            </div>

            {/* Close */}
            <button onClick={() => setSelectedImg(null)}
              className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#2a2a2a] border border-[#3a3a3a] flex items-center justify-center text-gray-400 hover:text-white text-xs font-bold">
              ✕
            </button>

            {/* Navigation */}
            {[[-1, '-left-12', '←'], [1, '-right-12', '→']].map(([dir, pos, arrow]) => (
              <div key={String(arrow)} className={`absolute top-1/2 -translate-y-1/2 ${pos}`}>
                <button onClick={() => navImg(dir as 1 | -1)}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white font-bold transition-all">
                  {arrow}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ApiBadge({ status }: { status: ApiStatus | null }) {
  if (!status) return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f1f5f9] border border-[#e2e8f0] text-[10px] text-[#64748b] font-semibold">
      <div className="w-1.5 h-1.5 rounded-full bg-[#94a3b8] animate-pulse" />
      Проверка...
    </div>
  );

  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-semibold"
      style={status.valid
        ? { background: '#f0fdf4', borderColor: '#bbf7d0', color: '#15803d' }
        : status.hasKey
        ? { background: '#fefce8', borderColor: '#fde68a', color: '#92400e' }
        : { background: '#fef2f2', borderColor: '#fecaca', color: '#dc2626' }}>
      <div className="w-1.5 h-1.5 rounded-full"
        style={{ background: status.valid ? '#22c55e' : status.hasKey ? '#f59e0b' : '#ef4444' }} />
      {status.valid
        ? (() => { try { return new URL(status.apiUrl || '').hostname; } catch { return 'API'; } })()
        : status.hasKey ? 'Ключ невалиден' : 'Нет API ключа'}
    </div>
  );
}
