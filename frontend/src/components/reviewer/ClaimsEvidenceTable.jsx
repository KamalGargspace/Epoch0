import { FileCheck2 } from 'lucide-react';
import { ClaimPill } from '../common/StatusBadge';

export function ClaimsEvidenceTable({ claims = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <FileCheck2 className="h-4 w-4 text-bank-blue" />
        <h2 className="text-sm font-semibold text-slate-900">1. Traceable Claims & Evidence</h2>
      </div>

      <div className="mt-3 space-y-3">
        {claims.map((claim) => (
          <div
            key={claim.claimType}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold text-slate-800">{claim.claimType}</span>
              <ClaimPill status={claim.status} />
            </div>

            <div className="mt-1.5 text-slate-700">
              <span className="text-slate-500">Claimed:</span>{' '}
              <strong className="text-slate-900">{claim.claimedValue}</strong>
            </div>

            <div className="mt-1 text-[11px] text-slate-500">
              Rule: <span className="font-mono text-slate-700">{claim.ruleResult}</span>
            </div>

            {claim.evidence?.length > 0 ? (
              <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                {claim.evidence.map((ev, idx) => (
                  <div
                    key={`${ev.documentId}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-1 rounded bg-white px-2 py-1 border border-slate-200"
                  >
                    <span>
                      <strong className="text-slate-700">{ev.source}</strong>.{ev.field}:{' '}
                      <span className="font-medium text-slate-900">{ev.extractedValue}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {(ev.confidence * 100).toFixed(0)}% conf
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2 rounded border border-dashed border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-500">
                No supporting document evidence uploaded yet.
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
