import { AlertTriangle, Bot, GitCompare } from 'lucide-react';
import { RiskBadge } from '../common/StatusBadge';

const BAND_STYLES = {
  MATCH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AMBIGUOUS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  MISMATCH: 'bg-amber-50 text-amber-800 border-amber-200',
  INCONCLUSIVE: 'bg-slate-100 text-slate-700 border-slate-300',
};

const BAND_FRIENDLY = {
  MATCH: 'Same Person',
  AMBIGUOUS: 'Variation — Confirm',
  MISMATCH: 'Different Name',
  INCONCLUSIVE: 'Missing Doc',
};

export function NameMatchPanel({ nameChecks = [], riskIndicators = [], incomeCheck = null }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="border-b border-slate-100 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-[#1858A8]" />
              <h2 className="text-sm font-bold text-[#0D3166]">
                2. Smart Name Comparison Across Files
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">92%+ = Match</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Initials and swapped word order are flagged for polite review—not auto-rejected.
          </p>
        </div>

        {nameChecks.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Run verification checks to see how names compare across documents.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {nameChecks.map((check, idx) => {
              const pct = Math.round((check.score || 0) * 100);
              return (
                <div
                  key={`${check.pair}-${idx}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold capitalize text-slate-800">
                      {check.pair.replace(/_/g, ' ')}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        BAND_STYLES[check.band] || BAND_STYLES.INCONCLUSIVE
                      }`}
                    >
                      {BAND_FRIENDLY[check.band] || check.band} ({pct}%)
                    </span>
                  </div>

                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-500">Form:</span>{' '}
                      <span className="font-medium text-slate-900">{check.form_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Document:</span>{' '}
                      <span className="font-medium text-slate-900">{check.document_name}</span>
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

                  {check.ai_recommendation && (
                    <div className="mt-2 flex items-start gap-2 rounded-md border border-purple-200 bg-purple-50/70 p-2 text-[11px] text-purple-900">
                      <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-700" />
                      <div>
                        <strong>AI Suggestion (Advisory Only): {check.ai_recommendation}</strong>
                        {check.ai_reasoning && (
                          <p className="text-purple-800">{check.ai_reasoning}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {incomeCheck && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="font-bold text-[#0D3166]">Income Check (±15% Tolerance)</span>
            <span className="font-semibold text-slate-700">{incomeCheck.status}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-slate-600">
            <div>
              Form Annual Pay:{' '}
              <strong className="text-slate-900">
                ${Number(incomeCheck.declared_annual_income || 0).toLocaleString()}
              </strong>
            </div>
            <div>
              Salary Slip Annual:{' '}
              <strong className="text-slate-900">
                {incomeCheck.salary_slip_annual != null
                  ? `$${Number(incomeCheck.salary_slip_annual).toLocaleString()}`
                  : 'Not available'}
              </strong>
            </div>
          </div>
          {incomeCheck.note && <p className="mt-1.5 text-slate-600">{incomeCheck.note}</p>}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h3 className="text-sm font-bold text-[#0D3166]">
            Items to Double-Check ({riskIndicators.length})
          </h3>
        </div>
        {riskIndicators.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No discrepancies flagged.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {riskIndicators.map((ri, idx) => (
              <li
                key={`${ri.indicator_type}-${idx}`}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    {ri.indicator_type.replace(/_/g, ' ')}
                  </span>
                  <RiskBadge severity={ri.severity} />
                </div>
                <p className="mt-1 text-slate-600">{ri.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
