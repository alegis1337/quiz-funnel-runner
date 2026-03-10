import { create } from 'zustand';
import type { Funnel, BotConfig, ScreenResult, LogEntry, Tab } from '../types';

const API = 'http://localhost:3001';
const WS_URL = 'ws://localhost:3001';

interface AppState {
  tab: Tab;
  setTab: (tab: Tab) => void;

  funnels: Funnel[];
  addFunnel: (url: string) => void;
  removeFunnel: (id: string) => void;
  toggleFunnel: (id: string) => void;
  updateFunnelStatus: (id: string, status: Funnel['status'], steps?: number) => void;

  config: BotConfig;
  setConfig: (config: Partial<BotConfig>) => void;

  results: ScreenResult[];
  logs: LogEntry[];
  isRunning: boolean;
  runProgress: number;
  wsConnected: boolean;
  serverOnline: boolean;

  startRun: () => Promise<void>;
  stopRun: () => Promise<void>;
  resetRun: () => void;
  loadResults: () => Promise<void>;
  clearResults: () => Promise<void>;
  addLog: (entry: Omit<LogEntry, 'ts'>) => void;

  // WebSocket
  ws: WebSocket | null;
  connectWS: () => void;
  checkServer: () => Promise<void>;
}

const DEFAULT_FUNNELS: Funnel[] = [
  {
    id: 'f1',
    url: 'https://quiz.fitme.expert/intro-111',
    name: 'fitme.expert',
    enabled: true,
    status: 'idle',
    steps: 0,
  },
  {
    id: 'f2',
    url: 'https://madmuscles.com/funnel/default-uni-soft-new/step-one',
    name: 'madmuscles.com',
    enabled: true,
    status: 'idle',
    steps: 0,
  },
  {
    id: 'f3',
    url: 'https://dance-bit.com/welcomeBellyRef',
    name: 'dance-bit.com',
    enabled: true,
    status: 'idle',
    steps: 0,
  },
];

const DEFAULT_CONFIG: BotConfig = {
  defaultName: 'John',
  defaultHeight: '170',
  defaultWeight: '65',
  defaultAge: '30',
  defaultEmail: 'test@example.com',
  maxSteps: 60,
  delayMin: 600,
  delayMax: 1200,
  stopAtPaywall: true,
};

export const useAppStore = create<AppState>((set, get) => ({
  tab: 'funnels',
  setTab: (tab) => set({ tab }),

  funnels: DEFAULT_FUNNELS,
  addFunnel: (url) => {
    const hostname = (() => {
      try { return new URL(url).hostname; } catch { return url; }
    })();
    const funnel: Funnel = {
      id: `f_${Date.now()}`,
      url,
      name: hostname,
      enabled: true,
      status: 'idle',
      steps: 0,
    };
    set((s) => ({ funnels: [...s.funnels, funnel] }));
  },
  removeFunnel: (id) => set((s) => ({ funnels: s.funnels.filter((f) => f.id !== id) })),
  toggleFunnel: (id) =>
    set((s) => ({
      funnels: s.funnels.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)),
    })),
  updateFunnelStatus: (id, status, steps) =>
    set((s) => ({
      funnels: s.funnels.map((f) =>
        f.id === id ? { ...f, status, steps: steps ?? f.steps } : f
      ),
    })),

  config: DEFAULT_CONFIG,
  setConfig: (cfg) => set((s) => ({ config: { ...s.config, ...cfg } })),

  results: [],
  logs: [],
  isRunning: false,
  runProgress: 0,
  wsConnected: false,
  serverOnline: false,
  ws: null,

  addLog: (entry) =>
    set((s) => ({
      logs: [
        ...s.logs,
        { ...entry, ts: new Date().toLocaleTimeString('ru-RU', { hour12: false }) },
      ].slice(-500), // держим последние 500 строк
    })),

  checkServer: async () => {
    try {
      const r = await fetch(`${API}/api/status`, { signal: AbortSignal.timeout(2000) });
      if (r.ok) {
        set({ serverOnline: true });
        return;
      }
    } catch {}
    set({ serverOnline: false });
  },

  connectWS: () => {
    const existing = get().ws;
    if (existing && existing.readyState === WebSocket.OPEN) return;

    const { addLog, updateFunnelStatus } = get();

    let ws: WebSocket;
    try {
      ws = new WebSocket(WS_URL);
    } catch {
      set({ wsConnected: false });
      return;
    }

    ws.onopen = () => {
      set({ wsConnected: true, serverOnline: true });
      addLog({ level: 'success', message: '🔗 Подключено к серверу' });
    };

    ws.onclose = () => {
      set({ wsConnected: false, ws: null });
      // Переподключение через 3 сек
      setTimeout(() => {
        if (!get().ws) get().connectWS();
      }, 3000);
    };

    ws.onerror = () => {
      set({ wsConnected: false, serverOnline: false });
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleWSMessage(msg, get, set, addLog, updateFunnelStatus);
      } catch {}
    };

    set({ ws });
  },

  startRun: async () => {
    const { funnels, config, addLog, connectWS } = get();
    const enabled = funnels.filter((f) => f.enabled);

    if (enabled.length === 0) {
      addLog({ level: 'error', message: '❌ Нет активных воронок для запуска' });
      return;
    }

    // Убеждаемся что WS подключён
    connectWS();

    // Сбрасываем предыдущие результаты
    set((s) => ({
      results: [],
      logs: [],
      runProgress: 0,
      funnels: s.funnels.map((f) => ({ ...f, status: 'idle', steps: 0 })),
    }));

    addLog({ level: 'info', message: '🚀 Запускаю Quiz Funnel Runner...' });
    addLog({ level: 'info', message: `📋 Воронок: ${enabled.length}` });
    addLog({ level: 'info', message: `📱 Режим: iPhone 12 Pro (390×844)` });

    const payload = {
      funnels: enabled.map((f) => ({ id: f.id, url: f.url, name: f.name })),
      config: {
        maxSteps: config.maxSteps,
        delayMin: config.delayMin,
        delayMax: config.delayMax,
        stopAtPaywall: config.stopAtPaywall,
        defaults: {
          name: config.defaultName,
          email: config.defaultEmail,
          height: config.defaultHeight,
          weight: config.defaultWeight,
          age: config.defaultAge,
        },
      },
    };

    try {
      const r = await fetch(`${API}/api/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: r.statusText }));
        addLog({ level: 'error', message: `❌ Ошибка сервера: ${err.error}` });
        return;
      }

      set({ isRunning: true });
    } catch (err) {
      addLog({ level: 'error', message: `❌ Не удалось подключиться к серверу. Убедитесь что запущен: node server/index.js` });
      set({ serverOnline: false });
    }
  },

  stopRun: async () => {
    try {
      await fetch(`${API}/api/stop`, { method: 'POST' });
    } catch {}
    set({ isRunning: false });
  },

  resetRun: () =>
    set((s) => ({
      results: [],
      logs: [],
      isRunning: false,
      runProgress: 0,
      funnels: s.funnels.map((f) => ({ ...f, status: 'idle', steps: 0 })),
    })),

  loadResults: async () => {
    try {
      const r = await fetch(`${API}/api/results`);
      if (!r.ok) return;
      const data = await r.json();
      const results: ScreenResult[] = data.map((item: any, idx: number) => ({
        id: `${item.funnelName}_${item.step}_${idx}`,
        funnelId: item.funnelName,
        funnelName: item.funnelName,
        step: item.step,
        type: item.type,
        filename: item.filename,
        url: '',
        timestamp: new Date().toISOString(),
        screenshotUrl: `${API}${item.screenshotUrl}`,
      }));
      set({ results });
    } catch {}
  },

  clearResults: async () => {
    try {
      await fetch(`${API}/api/results`, { method: 'DELETE' });
      set({ results: [] });
    } catch {}
  },
}));

function handleWSMessage(
  msg: any,
  get: () => AppState,
  set: (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void,
  addLog: (entry: Omit<LogEntry, 'ts'>) => void,
  updateFunnelStatus: (id: string, status: Funnel['status'], steps?: number) => void,
) {
  switch (msg.type) {
    case 'log':
      addLog({ level: msg.level, message: msg.message });
      break;

    case 'run_started':
      set({ isRunning: true });
      break;

    case 'run_finished':
    case 'run_stopped':
      set({ isRunning: false, runProgress: 100 });
      // Подгружаем финальные результаты
      setTimeout(() => get().loadResults(), 1000);
      break;

    case 'funnel_start':
      updateFunnelStatus(msg.funnelId, 'running');
      break;

    case 'funnel_done':
      updateFunnelStatus(msg.funnelId, 'done', msg.steps);
      break;

    case 'funnel_error':
      updateFunnelStatus(msg.funnelId, 'error');
      addLog({ level: 'error', message: `❌ Ошибка: ${msg.error}` });
      break;

    case 'screenshot': {
      const result: ScreenResult = {
        id: `${msg.funnelId}_${msg.step}_${Date.now()}`,
        funnelId: msg.funnelId,
        funnelName: msg.funnelName,
        step: msg.step,
        type: msg.type_screen || msg.type,
        filename: msg.filename,
        url: msg.url,
        timestamp: new Date().toISOString(),
        screenshotUrl: `${API}${msg.screenshotUrl}`,
      };
      // Исправляем — поле type в screenshot событии это тип сообщения WS
      // Нам нужен тип экрана
      const screenType = msg.type_screen ?? (msg.filename?.match(/^\d+_(\w+)\.png$/)?.[1]) ?? 'other';
      result.type = screenType as ScreenResult['type'];
      set((s) => ({ results: [...s.results, result] }));
      break;
    }

    case 'progress':
      set({ runProgress: msg.percent });
      break;
  }
}
