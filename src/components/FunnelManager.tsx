import { useState } from 'react';
import { Plus, Trash2, Globe, ToggleLeft, ToggleRight, ExternalLink } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { FunnelStatusBadge } from './StatusBadge';

export function FunnelManager() {
  const { funnels, addFunnel, removeFunnel, toggleFunnel } = useAppStore();
  const [newUrl, setNewUrl] = useState('');
  const [error, setError] = useState('');

  const handleAdd = () => {
    const trimmed = newUrl.trim();
    if (!trimmed) { setError('Введите URL'); return; }
    try {
      new URL(trimmed);
    } catch {
      setError('Неверный URL (должен начинаться с https://)');
      return;
    }
    if (funnels.some((f) => f.url === trimmed)) {
      setError('Этот URL уже добавлен в список');
      return;
    }
    addFunnel(trimmed);
    setNewUrl('');
    setError('');
  };

  const enabledCount = funnels.filter((f) => f.enabled).length;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-lg">Квиз-воронки</h2>
          <p className="text-gray-400 text-sm">{enabledCount} из {funnels.length} включено</p>
        </div>
        <div className="bg-indigo-900/40 border border-indigo-700/50 rounded-lg px-3 py-1.5 text-center">
          <div className="text-indigo-300 font-bold text-xl">{funnels.length}</div>
          <div className="text-indigo-400 text-xs">воронок</div>
        </div>
      </div>

      {/* Добавить воронку */}
      <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
        <label className="text-gray-300 text-sm font-medium mb-2 block">Добавить URL воронки</label>
        <div className="flex gap-2">
          <input
            type="url"
            value={newUrl}
            onChange={(e) => { setNewUrl(e.target.value); setError(''); }}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="https://quiz.example.com/start"
            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />
          <button
            onClick={handleAdd}
            className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg px-3 py-2 flex items-center gap-1.5 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> Добавить
          </button>
        </div>
        {error && <p className="text-red-400 text-xs mt-1.5">{error}</p>}
      </div>

      {/* Список воронок */}
      <div className="space-y-2">
        {funnels.map((funnel, idx) => (
          <div
            key={funnel.id}
            className={`bg-gray-800 border rounded-xl p-4 transition-all ${
              funnel.enabled ? 'border-gray-700' : 'border-gray-800 opacity-60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-gray-700 text-gray-400 text-xs font-bold shrink-0 mt-0.5">
                {idx + 1}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Globe className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="text-white font-medium text-sm truncate">{funnel.name}</span>
                  <FunnelStatusBadge status={funnel.status} />
                  {funnel.steps > 0 && (
                    <span className="text-gray-400 text-xs">{funnel.steps} экранов</span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-gray-500 text-xs">
                  <span className="truncate max-w-xs">{funnel.url}</span>
                  <a
                    href={funnel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-400 hover:text-indigo-300 shrink-0 ml-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => toggleFunnel(funnel.id)}
                  className="text-gray-400 hover:text-white transition-colors"
                  title={funnel.enabled ? 'Отключить' : 'Включить'}
                >
                  {funnel.enabled ? (
                    <ToggleRight className="w-5 h-5 text-indigo-400" />
                  ) : (
                    <ToggleLeft className="w-5 h-5" />
                  )}
                </button>
                <button
                  onClick={() => removeFunnel(funnel.id)}
                  className="text-gray-600 hover:text-red-400 transition-colors"
                  title="Удалить"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {funnels.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <Globe className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p>Нет воронок. Добавьте первый URL выше.</p>
        </div>
      )}

      {/* Инфо-блок */}
      <div className="bg-blue-950/40 border border-blue-800/40 rounded-xl p-4">
        <h3 className="text-blue-300 text-sm font-semibold mb-2">ℹ️ Как это работает</h3>
        <ul className="text-blue-200/70 text-xs space-y-1">
          <li>• Каждая воронка открывается в разрешении iPhone 12 Pro (390×844)</li>
          <li>• Бот кликает первый ответ на вопросах, вводит дефолтные значения в поля</li>
          <li>• Останавливается и делает скриншот при обнаружении пейволла</li>
          <li>• Результаты сохраняются в папку <code className="bg-blue-900/40 px-1 rounded">results/</code></li>
        </ul>
      </div>
    </div>
  );
}
