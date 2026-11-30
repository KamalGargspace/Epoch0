import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Upload } from 'lucide-react';
import { getApplication, reuploadApplicationDocument } from '../api/applications';
import { DOC_TYPE_LABELS, REQUIRED_DOC_TYPES } from '../schemas/applicationSchema';
import { StatusBadge } from '../components/common/StatusBadge';
import { PipelineStepper } from '../components/applicant/PipelineStepper';
import { useAuth } from '../context/AuthContext';

function SimpleProgressTracker({ status }) {
  const s = (status || '').toLowerCase();
  const activeStep =
    s === 'ready_for_credit_review' || s === 'approved'
      ? 4
      : s === 'manual_review' || s === 'under_review'
        ? 3
        : s === 'needs_action' || s === 'blocked_ineligible' || s === 'rejected'
          ? 2
          : 1;

  const milestones = [
    { id: 1, title: 'Submitted', desc: 'Form & files received' },
    { id: 2, title: 'Doc Check', desc: 'Details compared' },
    { id: 3, title: 'Officer Review', desc: 'Human confirmation' },
    { id: 4, title: 'Ready for Credit', desc: 'Sent to lending team' },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
        Where Your Application Stands
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        {milestones.map((m) => {
          const done = activeStep >= m.id;
          return (
            <div
              key={m.id}
              className={`rounded-lg border p-3 ${
                done
                  ? 'border-blue-200 bg-blue-50/60 dark:border-blue-800 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-slate-50/50 opacity-70 dark:border-slate-800 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-4 w-4 ${done ? 'text-[#1858A8] dark:text-blue-400' : 'text-slate-300 dark:text-slate-600'}`}
                />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {m.title}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{m.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ApplicationDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showTechnical, setShowTechnical] = useState(false);

  const { data: app, isLoading, error } = useQuery({
    queryKey: ['application', id],
    queryFn: () => getApplication(id),
  });

  const reuploadMutation = useMutation({
    mutationFn: reuploadApplicationDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['application', id] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['review-applications'] });
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading application...
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900 dark:bg-slate-900">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          {error?.message || 'Not found'}
        </p>
        <Link to="/applications" className="mt-3 inline-block text-xs text-blue-600 hover:underline">
          ← Back to Track
        </Link>
      </div>
    );
  }

  const uploadedSet = new Set(app.documents_uploaded || []);
  const missingTypes = REQUIRED_DOC_TYPES.filter((dt) => !uploadedSet.has(dt));
  const statusLower = (app.status || '').toLowerCase();
  const canUploadMore = statusLower === 'submitted' || statusLower === 'needs_action';

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/applications"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Track Applications
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
              {app.applicant_name || `Application ${app.application_id}`}
            </h1>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {app.application_id}
            </span>
            <StatusBadge status={app.status} />
          </div>
        </div>

        {(user?.role === 'reviewer' || user?.role === 'admin') && (
          <Link
            to={`/review/${app.application_id}`}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#0D3166] hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
          >
            Open Reviewer View →
          </Link>
        )}
      </div>

      {/* Clear Next-Step Banner */}
      <div
        className={`rounded-xl border p-4 ${
          statusLower === 'ready_for_credit_review' || statusLower === 'approved'
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
            : statusLower === 'needs_action'
              ? 'border-amber-200 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
              : statusLower === 'blocked_ineligible' || statusLower === 'rejected'
                ? 'border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'
                : 'border-indigo-200 bg-indigo-50/70 dark:border-indigo-800 dark:bg-indigo-950/30'
        }`}
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-slate-700 dark:text-slate-200" />
          <div className="flex-1">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              What Happens Next
            </div>
            <p className="mt-1 text-sm text-slate-900 dark:text-slate-100">
              {app.message_for_applicant ||
                (statusLower === 'submitted'
                  ? 'We received your application and files. A bank reviewer will run checks shortly.'
                  : 'Your application is currently being reviewed by our team.')}
            </p>

            {canUploadMore && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(missingTypes.length > 0 ? missingTypes : REQUIRED_DOC_TYPES).map((dt) => (
                  <label
                    key={dt}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadedSet.has(dt) ? `Update ${DOC_TYPE_LABELS[dt]}` : `Upload ${DOC_TYPE_LABELS[dt]}`}
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        reuploadMutation.mutate({
                          applicationId: app.application_id,
                          docPayload: {
                            doc_type: dt,
                            fileName: file.name,
                            file,
                            extractedName: app.applicant_name,
                            confidence: 0.96,
                          },
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <SimpleProgressTracker status={app.status} />

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
          Your Documents ({uploadedSet.size} of 4 provided)
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {REQUIRED_DOC_TYPES.map((dt) => {
            const uploaded = uploadedSet.has(dt);
            return (
              <div
                key={dt}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs ${
                  uploaded
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30'
                    : 'border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${uploaded ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'}`}
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {DOC_TYPE_LABELS[dt]}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  {uploaded ? 'Received' : 'Needed'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowTechnical((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1858A8] hover:underline dark:text-blue-400"
        >
          {showTechnical ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          {showTechnical ? 'Hide detailed verification steps' : 'Show detailed verification steps'}
        </button>

        {showTechnical && <PipelineStepper stages={app.report?.pipeline_stages || []} />}
      </div>
    </div>
  );
}
