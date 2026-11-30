import { Bot, CheckCircle2, Clock, Cpu, Globe } from 'lucide-react';

function getStageBadge(type) {
  if (type === 'AI') {
    return {
      icon: Bot,
      classes: 'bg-purple-50 text-purple-700 border-purple-200',
    };
  }
  if (type === 'Rules + AI') {
    return {
      icon: Bot,
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    };
  }
  if (type === 'Simulated') {
    return {
      icon: Globe,
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    icon: Cpu,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function PipelineStepper({ stages = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">13-Stage Verification Pipeline</h3>
          <p className="text-xs text-slate-500">
            Deterministic policy rules handle decisions; AI is isolated to extraction, grey-zone
            advice, and clear messaging.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500">{stages.length} / 13 stages</span>
      </div>

      <ol className="mt-4 space-y-2.5">
        {stages.map((stage) => {
          const badge = getStageBadge(stage.type);
          const TypeIcon = badge.icon;
          return (
            <li
              key={stage.stageNumber}
              className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">
                      #{stage.stageNumber}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{stage.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium ${badge.classes}`}
                    >
                      <TypeIcon className="h-3 w-3" />
                      {stage.type}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{stage.summary}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-xs text-slate-400">
                <Clock className="h-3 w-3" />
                {stage.durationMs}ms
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
