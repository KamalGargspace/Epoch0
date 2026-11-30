import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail, ShieldBan } from 'lucide-react';
import { reviewerDecisionSchema } from '../../schemas/applicationSchema';

const DECISION_OPTIONS = [
  {
    value: 'approve',
    label: 'Approve for Credit Review',
    hint: 'Details verified — send to lending team.',
    icon: CheckCircle2,
    activeClasses:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200',
  },
  {
    value: 'needs_action',
    label: 'Ask Applicant to Clarify',
    hint: 'Request proof or an updated document.',
    icon: Mail,
    activeClasses:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
  },
  {
    value: 'reject',
    label: 'Decline Application',
    hint: 'Stop application with a written reason.',
    icon: ShieldBan,
    activeClasses:
      'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200',
  },
];

export function DecisionPanel({
  defaultEmailDraft = '',
  reviewerReason = '',
  isPending,
  errorMessage = '',
  onSubmitDecision,
}) {
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(reviewerDecisionSchema),
    defaultValues: {
      decision: 'approve',
      reason: reviewerReason || '',
      email_to_send: defaultEmailDraft || '',
    },
  });

  useEffect(() => {
    if (defaultEmailDraft) {
      setValue('email_to_send', defaultEmailDraft);
    }
  }, [defaultEmailDraft, setValue]);

  const selected = watch('decision');

  return (
    <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-bold text-[#0D3166] dark:text-blue-300">Final Decision</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        You decide the outcome. Everything is recorded in the audit log.
      </p>

      <form onSubmit={handleSubmit(onSubmitDecision)} className="mt-4 space-y-4">
        <div className="space-y-2">
          {DECISION_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selected === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  active
                    ? `${opt.activeClasses} ring-1 ring-slate-300 dark:ring-slate-600`
                    : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300'
                }`}
              >
                <input
                  type="radio"
                  value={opt.value}
                  {...register('decision')}
                  className="mt-0.5"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-xs opacity-80">{opt.hint}</div>
                </div>
              </label>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Reason (Required, min 10 characters)
          </label>
          <textarea
            rows={2}
            {...register('reason')}
            placeholder="e.g., All documents match the applicant's details."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {errors.reason && <p className="mt-1 text-xs text-rose-600">{errors.reason.message}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Message to Applicant (Optional)
          </label>
          <textarea
            rows={4}
            {...register('email_to_send')}
            placeholder="Message draft appears here after running checks..."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {errorMessage && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-lg bg-[#0D3166] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1858A8] disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          {isPending ? 'Saving...' : 'Confirm Decision'}
        </button>
      </form>
    </div>
  );
}
