import { Sparkles } from 'lucide-react';
import { DEMO_PRESETS } from '../../api/mocks/presets';

export function DemoPresetBar({ activePresetId, onSelectPreset }) {
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#1858A8] dark:text-blue-400" />
          <h2 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
            Quick Sample Fill (1-Click)
          </h2>
        </div>
        <span className="text-xs text-slate-600 dark:text-slate-400">
          Pick any example to auto-fill &amp; attach sample PDFs
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {DEMO_PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              title={preset.description}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#0D3166] bg-[#0D3166] text-white shadow-sm dark:border-blue-500 dark:bg-blue-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-slate-700'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {activePresetId && (
        <p className="mt-2.5 rounded-lg border border-blue-100 bg-white/80 px-3 py-1.5 text-xs text-[#0D3166] dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200">
          <strong>Sample scenario:</strong>{' '}
          {DEMO_PRESETS.find((p) => p.id === activePresetId)?.description}
        </p>
      )}
    </div>
  );
}
