import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Play,
} from 'lucide-react';
import {
  getReviewApplicationDetail,
  startSseVerification,
  submitReviewDecision,
} from '../api/reviews';
import { ClaimPill, RiskBadge, StatusBadge } from '../components/common/StatusBadge';
import { DecisionPanel } from '../components/reviewer/DecisionPanel';
import { PipelineStepper } from '../components/applicant/PipelineStepper';

const BAND_LABEL = {
  MATCH: 'Matched',
  AMBIGUOUS: 'Check Variation',
  MISMATCH: 'Different Name',
  INCONCLUSIVE: 'Missing',
};

const BAND_STYLE = {
  MATCH:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
  AMBIGUOUS:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800',
  MISMATCH:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
  INCONCLUSIVE:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function CaseComparePage() {
  const { taskId: applicationId } = useParams();
  const queryClient = useQueryClient();
  const [sseEvents, setSseEvents] = useState([]);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [showTechnical, setShowTechnical] = useState(false);
  const closeSseRef = useRef(null);

  const { data: app, isLoading, error } = useQuery({
    queryKey: ['review-case', applicationId],
    queryFn: () => getReviewApplicationDetail(applicationId),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ decision, reason, email_to_send }) =>
      submitReviewDecision({
        applicationId,
        applicantEmail: app?.applicant_email || app?.form_data?.email,
        decision,
        reason,
        email_to_send,
      }),
    onSuccess: () => {
      setDecisionError('');
      queryClient.invalidateQueries({ queryKey: ['review-case', applicationId] });
      queryClient.invalidateQueries({ queryKey: ['review-applications'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => {
      setDecisionError(err.message || 'Could not save decision');
    },
  });

  function handleRunSseVerify() {
    if (closeSseRef.current) closeSseRef.current();
    setSseEvents([]);
    setVerifyError('');
    setIsVerifying(true);
    setShowTechnical(true);

    closeSseRef.current = startSseVerification(applicationId, {
      onEvent: (evt) => {
        if (evt.event === 'stage_complete' || evt.event === 'stage_error' || evt.event === 'stage_start') {
          setSseEvents((prev) => {
            const filtered = prev.filter((item) => item.stage !== evt.stage);
            return [
              ...filtered,
              {
                stage: evt.stage || prev.length + 1,
                name: evt.stage_name || `Stage ${evt.stage}`,
                status:
                  evt.event === 'stage_error'
                    ? 'failed'
                    : evt.event === 'stage_start'
                      ? 'running'
                      : 'passed',
                detail: evt.error || (evt.data ? JSON.stringify(evt.data) : 'Processing...'),
              },
            ].sort((a, b) => a.stage - b.stage);
          });
        }
      },
      onDone: () => {
        setIsVerifying(false);
        queryClient.invalidateQueries({ queryKey: ['review-case', applicationId] });
        queryClient.invalidateQueries({ queryKey: ['review-applications'] });
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      },
      onError: () => {
        setIsVerifying(false);
        setVerifyError('Could not connect to verification stream.');
      },
    });
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading case review...
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900 dark:bg-slate-900">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          {error?.message || 'Case not found'}
        </p>
        <Link to="/review" className="mt-3 inline-block text-xs text-blue-600 hover:underline">
          ← Back to Review Queue
        </Link>
      </div>
    );
  }

  const report = app.report || {};
  const form = app.form_data || {};
  const nameChecks = report.name_checks || [];
  const riskIndicators = report.risk_indicators || [];
  const claims = report.claims || [];
  const incomeCheck = report.income_check || null;
  const displayedStages = sseEvents.length > 0 ? sseEvents : report.pipeline_stages || [];

  const matchedNamesCount = nameChecks.filter((n) => n.band === 'MATCH').length;
  const taxClaim = claims.find((c) => c.claim_type === 'TAX_ID');
  const dobClaim = claims.find((c) => c.claim_type === 'DATE_OF_BIRTH');
  const employerClaim = claims.find((c) => c.claim_type === 'EMPLOYER');
  const docsByType = Object.fromEntries((app.documents || []).map((d) => [d.doc_type, d]));
  const slipIncomeDisplay =
    incomeCheck?.salary_slip_annual ?? incomeCheck?.extracted_net_income ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/review"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Review Queue
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
              {app.applicant_name || form.full_name}
            </h1>
            <StatusBadge status={app.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            ID: <span className="font-mono">{app.application_id}</span> · Employer:{' '}
            <strong>{form.employer_name}</strong> · Loan:{' '}
            <strong>
              ${Number(app.loan_amount || form.loan_amount_requested || 0).toLocaleString()}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunSseVerify}
          disabled={isVerifying}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1858A8] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0D3166] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Play className="h-3.5 w-3.5" />
          {isVerifying ? 'Running Checks...' : 'Run AI Verification'}
        </button>
      </div>

      {verifyError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {verifyError}
        </div>
      )}

      {/* 3 Simple At-a-Glance Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Name Check</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {nameChecks.length > 0
              ? `${matchedNamesCount} of ${nameChecks.length} Matched`
              : 'Not Checked Yet'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Form name: {form.full_name}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tax ID</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              {taxClaim?.claimed_value || app.masked_tax_id || 'Provided'}
            </span>
            {taxClaim && <ClaimPill status={taxClaim.status} />}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {taxClaim?.rule_result || 'Masked for privacy'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Annual Income
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-lg font-bold text-slate-900 dark:text-white">
              ${Number(form.declared_annual_income || 0).toLocaleString()}
            </span>
            {incomeCheck && <ClaimPill status={incomeCheck.status} />}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {slipIncomeDisplay != null
              ? `Salary slip: $${Number(slipIncomeDisplay).toLocaleString()}`
              : 'Awaiting salary slip check'}
          </div>
        </div>
      </div>

      {/* Spacious 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Main Evidence & Summary (7 cols) */}
        <div className="space-y-4 lg:col-span-7">
          {/* Plain-English Alert / Green Check */}
          {riskIndicators.length === 0 && nameChecks.length > 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <strong>All checks passed.</strong> Name, Tax ID, and income match across every
                document.
              </div>
            </div>
          ) : riskIndicators.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                {riskIndicators.length} Item(s) Need Your Attention
              </div>
              <ul className="mt-2.5 space-y-2">
                {riskIndicators.map((ri, idx) => (
                  <li
                    key={idx}
                    className="flex items-start justify-between gap-2 rounded-lg bg-white/80 p-2.5 text-xs text-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
                  >
                    <span>{ri.description}</span>
                    <RiskBadge severity={ri.severity} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* One Unified Document Check Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <h2 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
                Document Comparison
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Side-by-side comparison between the application form and each uploaded file.
              </p>
            </div>

            {nameChecks.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Click <strong>Run AI Verification</strong> to compare uploaded documents.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {nameChecks.map((check, idx) => {
                  const docKey = check.doc_type || check.pair.replace(/^Form vs\s+/i, '');
                  const docMeta = docsByType[docKey];
                  const pct = Math.round((check.score || 0) * 100);

                  return (
                    <div key={idx} className="px-5 py-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                          {docKey.replace(/_/g, ' ')}
                        </div>
                        <div className="flex items-center gap-2">
                          {docMeta?.presigned_url && (
                            <a
                              href={docMeta.presigned_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#1858A8] hover:underline dark:text-blue-400"
                            >
                              View File <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              BAND_STYLE[check.band] || BAND_STYLE.INCONCLUSIVE
                            }`}
                          >
                            {BAND_LABEL[check.band] || check.band} ({pct}%)
                          </span>
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-slate-600 dark:text-slate-400">
                        <span>
                          Document name:{' '}
                          <strong className="text-slate-900 dark:text-slate-200">
                            {check.document_name}
                          </strong>
                        </span>
                        {docMeta && (
                          <span className="text-slate-400 dark:text-slate-500">
                            File: {docMeta.original_filename || docMeta.fileName}
                          </span>
                        )}
                      </div>

                      {check.ai_recommendation && (
                        <div className="mt-2 flex items-start gap-2 rounded-lg border border-purple-200 bg-purple-50/70 p-2.5 text-[11px] text-purple-900 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-200">
                          <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div>
                            <strong>AI Note: {check.ai_recommendation}</strong>
                            {check.ai_reasoning && <span> — {check.ai_reasoning}</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(dobClaim || employerClaim) && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
              {dobClaim && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Date of Birth:</span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {dobClaim.claimed_value}
                  </strong>
                  <ClaimPill status={dobClaim.status} />
                </div>
              )}
              {employerClaim && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Employer:</span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {employerClaim.claimed_value}
                  </strong>
                  <ClaimPill status={employerClaim.status} />
                </div>
              )}
            </div>
          )}

          {report.summary && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <div className="font-bold text-[#0D3166] dark:text-blue-300">AI Summary</div>
              <p className="mt-1 leading-relaxed">{report.summary}</p>
            </div>
          )}

          {/* Collapsible Technical Steps */}
          {displayedStages.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowTechnical((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1858A8] hover:underline dark:text-blue-400"
              >
                {showTechnical ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                {showTechnical
                  ? 'Hide verification steps'
                  : `Show verification steps (${displayedStages.length})`}
              </button>
              {showTechnical && (
                <div className="mt-2">
                  <PipelineStepper stages={displayedStages} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Decision Card (5 cols) */}
        <div className="lg:col-span-5">
          <DecisionPanel
            defaultEmailDraft={report.email_draft || ''}
            reviewerReason={app.reviewer_reason || ''}
            isPending={decisionMutation.isPending}
            errorMessage={decisionError}
            onSubmitDecision={(values) => decisionMutation.mutate(values)}
          />
        </div>
      </div>
    </div>
  );
}
