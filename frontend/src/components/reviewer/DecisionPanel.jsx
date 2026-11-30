import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, HelpCircle, ShieldBan } from 'lucide-react';
import { reviewerDecisionSchema } from '../../schemas/applicationSchema';

const DECISION_OPTIONS = [
  {
    value: 'PROCEED',
    label: 'Proceed to Credit Review',
    hint: 'Confirms variations are benign (READY_FOR_CREDIT_REVIEW)',
    icon: CheckCircle2,
    classes: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
  },
  {
    value: 'ASK_APPLICANT',
    label: 'Ask Applicant for Clarification',
    hint: 'Sends polite clarification request (NEEDS_ACTION)',
    icon: HelpCircle,
    classes: 'border-amber-200 bg-amber-50/70 text-amber-900',
  },
  {
    value: 'BLOCK',
    label: 'Block / Ineligible',
    hint: 'Stops onboarding with recorded policy reason (BLOCKED_INELIGIBLE)',
    icon: ShieldBan,
    classes: 'border-rose-200 bg-rose-50/70 text-rose-900',
  },
];

export function DecisionPanel({ currentTask, isPending, onSubmitDecision }) {
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(reviewerDecisionSchema),
    defaultValues: {
      decision: currentTask?.decision || 'PROCEED',
      reason: currentTask?.reason || '',
    },
  });

  const selected = watch('decision');

  return (
    <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-sm font-semibold text-slate-900">3. Human Reviewer Decision</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          AI never auto-approves or auto-rejects. Every decision writes an audit chain record.
        </p>
      </div>

      {currentTask?.status === 'RESOLVED' && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
          <strong>Resolved:</strong> {currentTask.decision} — {currentTask.reason}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmitDecision)} className="mt-3 space-y-3">
        <div className="space-y-2">
          {DECISION_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selected === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition ${
                  active ? `${opt.classes} ring-1 ring-slate-400` : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <input
                  type="radio"
                  value={opt.value}
                  {...register('decision')}
                  className="mt-0.5"
                />
                <div>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-80">{opt.hint}</div>
                </div>
              </label>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Written Audit Reason (Required)
          </label>
          <textarea
            rows={3}
            {...register('reason')}
            placeholder="e.g., Confirmed R. K. Sharma matches Rahul Kumar Sharma via Tax ID and matching DOB."
            className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-blue-500 focus:outline-none"
          />
          {errors.reason && <p className="mt-1 text-xs text-rose-600">{errors.reason.message}</p>}
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-lg bg-bank-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {isPending ? 'Recording Decision...' : 'Record Reviewer Decision'}
        </button>
      </form>
    </div>
  );
}
