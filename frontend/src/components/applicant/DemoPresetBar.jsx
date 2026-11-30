import { Sparkles } from 'lucide-react';
import { DEMO_PRESETS } from '../../api/mocks/presets';

export function DemoPresetBar({ activePresetId, onSelectPreset }) {
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            One-Click Synthetic Demo Presets
          </h2>
        </div>
        <span className="text-xs text-slate-600">
          Auto-fills form fields and attaches synthetic documents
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
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'border-bank-navy bg-bank-navy text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {activePresetId && (
        <p className="mt-2 text-xs text-blue-900">
          <strong>Selected:</strong>{' '}
          {DEMO_PRESETS.find((p) => p.id === activePresetId)?.description}
        </p>
      )}
    </div>
  );
}
