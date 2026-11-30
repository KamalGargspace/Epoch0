const STATUS_STYLES = {
  READY_FOR_CREDIT_REVIEW: {
    label: 'Ready for Credit Review',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  NEEDS_ACTION: {
    label: 'Clarification Needed',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  MANUAL_REVIEW: {
    label: 'Manual Review',
    classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-500',
  },
  BLOCKED_INELIGIBLE: {
    label: 'Ineligible (Policy)',
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
  },
  SUBMITTED: {
    label: 'Submitted',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
  DRAFT: {
    label: 'Draft',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export function StatusBadge({ status }) {
  const cfg = STATUS_STYLES[status] || {
    label: status || 'Unknown',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

const CLAIM_STYLES = {
  VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CONTRADICTED: 'bg-amber-50 text-amber-800 border-amber-200',
  UNVERIFIED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  INCONCLUSIVE: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function ClaimPill({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
        CLAIM_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}

const RISK_STYLES = {
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-amber-50 text-amber-800 border-amber-200',
  high: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function RiskBadge({ severity }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
        RISK_STYLES[severity] || RISK_STYLES.info
      }`}
    >
      {severity}
    </span>
  );
}
