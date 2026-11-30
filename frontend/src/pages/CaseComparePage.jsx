import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { getReviewCase, submitReviewDecision } from '../api/reviews';
import { StatusBadge } from '../components/common/StatusBadge';
import { ClaimsEvidenceTable } from '../components/reviewer/ClaimsEvidenceTable';
import { NameMatchPanel } from '../components/reviewer/NameMatchPanel';
import { DecisionPanel } from '../components/reviewer/DecisionPanel';

export function CaseComparePage() {
  const { taskId } = useParams();
  const queryClient = useQueryClient();

  const { data: app, isLoading, error } = useQuery({
    queryKey: ['review-case', taskId],
    queryFn: () => getReviewCase(taskId),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ decision, reason }) =>
      submitReviewDecision({ taskId: app?.reviewTask?.id || taskId, decision, reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review-case', taskId] });
      queryClient.invalidateQueries({ queryKey: ['review-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading 3-pane Case Compare...
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-rose-700">{error?.message || 'Case not found'}</p>
        <Link to="/review" className="mt-3 inline-block text-xs text-blue-600 hover:underline">
          ← Back to Review Queue
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/review"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Review Queue
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">
              Case Compare · {app.applicantDetails.fullName}
            </h1>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
              {app.id}
            </span>
            <StatusBadge status={app.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Employer: <strong>{app.applicantDetails.employerName}</strong> · Declared Income:{' '}
            <strong>${Number(app.applicantDetails.declaredIncome).toLocaleString()}/mo</strong> ·
            Loan: <strong>${Number(app.applicantDetails.loanAmount).toLocaleString()}</strong> ·
            Tax ID: <strong>{app.applicantDetails.maskedTaxId}</strong>
          </p>
        </div>

        <Link
          to={`/applications/${app.id}`}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          View 13-Stage Pipeline
        </Link>
      </div>

      {/* 3-Pane Case Compare */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <ClaimsEvidenceTable claims={app.claims} />
        </div>

        <div className="lg:col-span-5">
          <NameMatchPanel
            consistencyChecks={app.consistencyChecks}
            riskIndicators={app.riskIndicators}
          />
        </div>

        <div className="lg:col-span-3">
          <DecisionPanel
            currentTask={app.reviewTask}
            isPending={decisionMutation.isPending}
            onSubmitDecision={(values) => decisionMutation.mutate(values)}
          />
        </div>
      </div>
    </div>
  );
}
