import { useAppStore } from '../store/useAppStore';
import { Settings, Smartphone, Clock, User, Target } from 'lucide-react';

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-gray-300 text-sm font-medium mb-1.5 block">{label}</label>
      {children}
      {hint && <p className="text-gray-500 text-xs mt-1">{hint}</p>}
    </div>
  );
}

function Input({
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
    />
  );
}

export function ConfigPanel() {
  const { config, setConfig } = useAppStore();

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Settings className="w-5 h-5 text-indigo-400" />
        <h2 className="text-white font-semibold text-lg">Настройки бота</h2>
      </div>

      {/* Эмуляция iPhone */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Smartphone className="w-4 h-4 text-indigo-400" />
          <span className="text-white font-medium text-sm">Эмуляция iPhone</span>
          <span className="bg-green-900 text-green-300 text-xs px-2 py-0.5 rounded font-semibold">Активно</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Устройство', value: 'iPhone 12 Pro' },
            { label: 'Разрешение', value: '390×844' },
            { label: 'User Agent', value: 'Mobile Safari' },
          ].map((item) => (
            <div key={item.label} className="bg-gray-900 rounded-lg px-3 py-2 text-center">
              <div className="text-gray-400 text-xs">{item.label}</div>
              <div className="text-white text-xs font-medium mt-0.5">{item.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Дефолтные значения */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <User className="w-4 h-4 text-emerald-400" />
          <span className="text-white font-medium text-sm">Дефолтные значения ввода</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Имя" hint="Используется в полях с именем">
            <Input
              value={config.defaultName}
              onChange={(v) => setConfig({ defaultName: v })}
              placeholder="John"
            />
          </Field>
          <Field label="Email" hint="Используется в полях email">
            <Input
              value={config.defaultEmail}
              onChange={(v) => setConfig({ defaultEmail: v })}
              type="email"
              placeholder="test@example.com"
            />
          </Field>
          <Field label="Рост (см)" hint="По умолчанию: 170">
            <Input
              value={config.defaultHeight}
              onChange={(v) => setConfig({ defaultHeight: v })}
              type="number"
              placeholder="170"
            />
          </Field>
          <Field label="Вес (кг)" hint="По умолчанию: 65">
            <Input
              value={config.defaultWeight}
              onChange={(v) => setConfig({ defaultWeight: v })}
              type="number"
              placeholder="65"
            />
          </Field>
          <Field label="Возраст" hint="По умолчанию: 30">
            <Input
              value={config.defaultAge}
              onChange={(v) => setConfig({ defaultAge: v })}
              type="number"
              placeholder="30"
            />
          </Field>
        </div>
      </div>

      {/* Тайминги */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <Clock className="w-4 h-4 text-amber-400" />
          <span className="text-white font-medium text-sm">Тайминги и лимиты</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Мин. задержка (мс)" hint="Мин. ожидание между шагами">
            <Input
              value={config.delayMin}
              onChange={(v) => setConfig({ delayMin: Number(v) })}
              type="number"
              placeholder="800"
            />
          </Field>
          <Field label="Макс. задержка (мс)" hint="Макс. ожидание между шагами">
            <Input
              value={config.delayMax}
              onChange={(v) => setConfig({ delayMax: Number(v) })}
              type="number"
              placeholder="1800"
            />
          </Field>
          <Field label="Макс. шагов" hint="Лимит безопасности на воронку">
            <Input
              value={config.maxSteps}
              onChange={(v) => setConfig({ maxSteps: Number(v) })}
              type="number"
              placeholder="50"
            />
          </Field>
        </div>
      </div>

      {/* Поведение */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <Target className="w-4 h-4 text-red-400" />
          <span className="text-white font-medium text-sm">Настройки поведения</span>
        </div>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <div className="text-gray-200 text-sm">Остановка на пейволле</div>
            <div className="text-gray-500 text-xs">Сделать скриншот и остановиться при обнаружении пейволла</div>
          </div>
          <div
            onClick={() => setConfig({ stopAtPaywall: !config.stopAtPaywall })}
            className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer ${
              config.stopAtPaywall ? 'bg-indigo-600' : 'bg-gray-700'
            }`}
          >
            <div
              className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                config.stopAtPaywall ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </div>
        </label>

        <div className="border-t border-gray-700 pt-3">
          <div className="text-gray-400 text-xs font-medium mb-2">Автозакрытие попапов и баннеров</div>
          {[
            'Баннеры согласия cookie',
            'Попапы GDPR/Конфиденциальности',
            'Модальные окна при выходе',
            'Запросы push-уведомлений',
            'Виджеты чата и оверлеи',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2 py-1">
              <div className="w-3.5 h-3.5 rounded bg-indigo-600 flex items-center justify-center">
                <div className="w-2 h-1 border-b-2 border-l-2 border-white rotate-[-45deg] mt-0.5" />
              </div>
              <span className="text-gray-300 text-xs">{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Превью конфига */}
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
        <div className="text-gray-400 text-xs font-mono mb-2">Превью config.json</div>
        <pre className="text-green-400 text-xs font-mono overflow-x-auto">
{JSON.stringify({
  defaults: {
    name: config.defaultName,
    email: config.defaultEmail,
    height: config.defaultHeight,
    weight: config.defaultWeight,
    age: config.defaultAge,
  },
  timing: {
    delay_min_ms: config.delayMin,
    delay_max_ms: config.delayMax,
    max_steps: config.maxSteps,
  },
  behavior: {
    stop_at_paywall: config.stopAtPaywall,
    device: 'iPhone 12 Pro',
    viewport: '390x844',
  },
}, null, 2)}
        </pre>
      </div>
    </div>
  );
}
