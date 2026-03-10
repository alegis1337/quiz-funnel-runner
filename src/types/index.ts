export type ScreenType =
  | 'question'
  | 'info'
  | 'input'
  | 'email'
  | 'paywall'
  | 'chart'
  | 'checkout'
  | 'paywall_plan'
  | 'other';

export interface Funnel {
  id: string;
  url: string;
  name: string;
  enabled: boolean;
  status: 'idle' | 'running' | 'done' | 'error';
  steps: number;
}

export interface BotConfig {
  defaultName: string;
  defaultHeight: string;
  defaultWeight: string;
  defaultAge: string;
  defaultEmail: string;
  maxSteps: number;
  delayMin: number;
  delayMax: number;
  stopAtPaywall: boolean;
}

export interface ScreenResult {
  id: string;
  funnelId: string;
  funnelName: string;
  step: number;
  type: ScreenType;
  filename: string;
  timestamp: string;
  url: string;
  screenshotUrl: string; // URL к реальному скриншоту с сервера
}

export interface LogEntry {
  ts: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  funnelId?: string;
}

export type Tab = 'funnels' | 'config' | 'run' | 'results';
