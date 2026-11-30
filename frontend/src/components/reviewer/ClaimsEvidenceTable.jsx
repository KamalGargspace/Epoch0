import { FileCheck2 } from 'lucide-react';
import { ClaimPill } from '../common/StatusBadge';

const CLAIM_TITLES = {
  FULL_NAME: 'Applicant Full Name',
  TAX_ID: 'Tax Identifier',
  INCOME: 'Annual Income',
};

export function ClaimsEvidenceTable({ claims = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-4 w-4 text-[#1858A8]" />
          <h2 className="text-sm font-bold text-[#0D3166]">1. What the Applicant Claimed vs. Proof</h2>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Every check links directly to the source document field.
        </p>
      </div>

      {claims.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">
          Click &ldquo;Run Verification Checks&rdquo; above to extract and compare document proof.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {claims.map((claim, idx) => (
            <div
              key={`${claim.claim_type}-${idx}`}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {CLAIM_TITLES[claim.claim_type] || claim.claim_type}
                </span>
                <ClaimPill status={claim.status} />
              </div>

              <div className="mt-1.5 text-slate-700">
                <span className="text-slate-500">Entered on form:</span>{' '}
                <strong className="text-slate-900">{claim.claimed_value}</strong>
              </div>

              {(claim.rule_result || claim.financial_detail?.note) && (
                <div className="mt-1 text-[11px] text-slate-600">
                  {claim.rule_result || claim.financial_detail?.note}
                </div>
              )}

              {claim.evidence?.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                  {claim.evidence.map((ev, evIdx) => (
                    <div
                      key={evIdx}
                      className="flex flex-wrap items-center justify-between gap-1 rounded border border-slate-200 bg-white px-2 py-1"
                    >
                      {ev.source ? (
                        <>
                          <span>
                            <strong className="capitalize text-slate-700">
                              {ev.source.replace(/_/g, ' ')}
                            </strong>
                            : <span className="font-medium text-slate-900">{ev.extracted_value}</span>
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {Math.round((ev.confidence || 0) * 100)}% match conf.
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong className="capitalize text-slate-700">
                              {ev.doc_type.replace(/_/g, ' ')}
                            </strong>
                            : <span className="font-medium text-slate-900">{ev.doc_value}</span>
                          </span>
                          <span className="font-semibold text-[10px] text-slate-600">
                            {ev.matches ? 'Matches' : 'Differs'}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
