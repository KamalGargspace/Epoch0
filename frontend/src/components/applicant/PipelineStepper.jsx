import { Bot, CheckCircle2, Clock, Cpu, Globe, Loader2, XCircle } from 'lucide-react';

function getStageBadge(type) {
  if (type === 'AI') {
    return {
      icon: Bot,
      classes:
        'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    };
  }
  if (type === 'Rules + AI') {
    return {
      icon: Bot,
      classes:
        'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    };
  }
  if (type === 'Simulated') {
    return {
      icon: Globe,
      classes:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    };
  }
  return {
    icon: Cpu,
    classes:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export function PipelineStepper({ stages = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
        <h3 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
          Verification Steps ({stages.length})
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Rules decide · AI assists
        </span>
      </div>

      {stages.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          No verification steps recorded yet.
        </p>
      ) : (
        <ol className="mt-3 space-y-2">
          {stages.map((item, idx) => {
            const stageNum = item.stage ?? item.stageNumber ?? idx + 1;
            const stageName = item.name ?? item.stage_name ?? `Stage ${stageNum}`;
            const stageType =
              item.type || ([6, 11].includes(stageNum) ? 'AI' : stageNum === 7 ? 'Simulated' : 'Rules');
            const detail = item.detail ?? item.summary ?? '';
            const status = item.status || 'passed';
            const badge = getStageBadge(stageType);
            const TypeIcon = badge.icon;

            return (
              <li
                key={`${stageNum}-${stageName}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="flex items-start gap-2.5">
                  {status === 'running' ? (
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-blue-600" />
                  ) : status === 'failed' ? (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400">#{stageNum}</span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {stageName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.classes}`}
                      >
                        <TypeIcon className="h-3 w-3" />
                        {stageType}
                      </span>
                    </div>
                    {detail && (
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{detail}</p>
                    )}
                  </div>
                </div>

                {item.durationMs != null && (
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {item.durationMs}ms
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
