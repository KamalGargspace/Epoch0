import { AlertTriangle, Bot, GitCompare } from 'lucide-react';
import { RiskBadge } from '../common/StatusBadge';

const BAND_STYLES = {
  MATCH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AMBIGUOUS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  MISMATCH: 'bg-amber-50 text-amber-800 border-amber-200',
  INCONCLUSIVE: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function NameMatchPanel({ consistencyChecks = [], riskIndicators = [] }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-bank-blue" />
            <h2 className="text-sm font-semibold text-slate-900">
              2. Hybrid Name Pairs & AI Advisor
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">Match ≥ 0.92 · Ambiguous 0.75–0.92</span>
        </div>

        <div className="mt-3 space-y-3">
          {consistencyChecks.map((check) => {
            const pct = Math.round((check.similarityScore || 0) * 100);
            return (
              <div
                key={check.pairType}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-800">{check.pairType}</span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      BAND_STYLES[check.band] || BAND_STYLES.INCONCLUSIVE
                    }`}
                  >
                    {check.band} ({pct}%)
                  </span>
                </div>

                <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500">Form:</span>{' '}
                    <span className="font-medium text-slate-900">{check.formName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Doc:</span>{' '}
                    <span className="font-medium text-slate-900">
                      {check.extractedName || 'Missing document'}
                    </span>
                  </div>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      check.band === 'MATCH'
                        ? 'bg-emerald-500'
                        : check.band === 'AMBIGUOUS'
                          ? 'bg-indigo-500'
                          : 'bg-amber-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {check.reasonCodes?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {check.reasonCodes.map((rc) => (
                      <span
                        key={rc}
                        className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 border border-slate-200"
                      >
                        {rc}
                      </span>
                    ))}
                  </div>
                )}

                {check.aiRecommendation && (
                  <div className="mt-2 flex items-start gap-2 rounded-md border border-purple-200 bg-purple-50/70 p-2 text-[11px] text-purple-900">
                    <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-700" />
                    <div>
                      <strong>AI Advisor (Recommends Only): {check.aiRecommendation.verdict}</strong>
                      <p className="text-purple-800">{check.aiRecommendation.note}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Risk Indicators ({riskIndicators.length})
          </h3>
        </div>
        {riskIndicators.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No discrepancies or risk signals detected.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {riskIndicators.map((ri, idx) => (
              <li
                key={`${ri.code}-${idx}`}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-800">{ri.code}</span>
                  <RiskBadge severity={ri.severity} />
                </div>
                <p className="mt-1 text-slate-600">{ri.description}</p>
                <div className="mt-1 text-[10px] text-slate-400">Source: {ri.sourceDocId}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
