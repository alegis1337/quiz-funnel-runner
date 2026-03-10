import type { ScreenType } from '../types';

const TYPE_STYLES: Record<ScreenType, { bg: string; text: string; label: string }> = {
  question:     { bg: 'bg-indigo-900',  text: 'text-indigo-300',  label: 'вопрос' },
  info:         { bg: 'bg-sky-900',     text: 'text-sky-300',     label: 'инфо' },
  input:        { bg: 'bg-emerald-900', text: 'text-emerald-300', label: 'ввод' },
  email:        { bg: 'bg-amber-900',   text: 'text-amber-300',   label: 'email' },
  paywall:      { bg: 'bg-red-900',     text: 'text-red-300',     label: 'пейволл' },
  chart:        { bg: 'bg-violet-900',  text: 'text-violet-300',  label: 'график' },
  checkout:     { bg: 'bg-pink-900',    text: 'text-pink-300',    label: 'оплата' },
  paywall_plan: { bg: 'bg-orange-900',  text: 'text-orange-300',  label: 'тариф' },
  other:        { bg: 'bg-gray-800',    text: 'text-gray-400',    label: 'другое' },
};

export function StatusBadge({ type }: { type: ScreenType }) {
  const style = TYPE_STYLES[type] ?? TYPE_STYLES.other;
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-mono font-semibold ${style.bg} ${style.text}`}>
      {style.label}
    </span>
  );
}

export function FunnelStatusBadge({ status }: { status: 'idle' | 'running' | 'done' | 'error' }) {
  const styles = {
    idle:    { cls: 'bg-gray-800 text-gray-400', label: 'ожидание' },
    running: { cls: 'bg-yellow-900 text-yellow-300 animate-pulse', label: 'работает' },
    done:    { cls: 'bg-green-900 text-green-300', label: 'готово' },
    error:   { cls: 'bg-red-900 text-red-300', label: 'ошибка' },
  };
  const s = styles[status];
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${s.cls}`}>
      {s.label}
    </span>
  );
}
