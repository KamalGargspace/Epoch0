import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, FileText, Upload } from 'lucide-react';
import { getApplication, reuploadApplicationDocument } from '../api/applications';
import { DOC_TYPE_LABELS, REQUIRED_DOC_TYPES } from '../schemas/applicationSchema';
import { StatusBadge } from '../components/common/StatusBadge';
import { PipelineStepper } from '../components/applicant/PipelineStepper';

export function ApplicationDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();

  const { data: app, isLoading, error } = useQuery({
    queryKey: ['application', id],
    queryFn: () => getApplication(id),
  });

  const reuploadMutation = useMutation({
    mutationFn: reuploadApplicationDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['application', id] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['review-tasks'] });
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading application pipeline...
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-rose-700">{error?.message || 'Not found'}</p>
        <Link to="/applications" className="mt-3 inline-block text-xs text-blue-600 hover:underline">
          ← Back to Applications
        </Link>
      </div>
    );
  }

  const missingTypes = REQUIRED_DOC_TYPES.filter(
    (dt) => !app.documents?.some((d) => d.docType === dt)
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/applications"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Applications
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{app.applicantDetails.fullName}</h1>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
              {app.id}
            </span>
            <StatusBadge status={app.status} />
          </div>
        </div>

        {(app.status === 'MANUAL_REVIEW' || app.reviewTask) && (
          <Link
            to={`/review/${app.reviewTask?.id || app.id}`}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Open in Reviewer Case Compare →
          </Link>
        )}
      </div>

      {/* Plain-English Applicant Message Banner */}
      <div
        className={`rounded-xl border p-4 ${
          app.status === 'READY_FOR_CREDIT_REVIEW'
            ? 'border-emerald-200 bg-emerald-50/70'
            : app.status === 'NEEDS_ACTION'
              ? 'border-amber-200 bg-amber-50/70'
              : app.status === 'BLOCKED_INELIGIBLE'
                ? 'border-rose-200 bg-rose-50/70'
                : 'border-indigo-200 bg-indigo-50/70'
        }`}
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
          <div className="flex-1">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Onboarding Status Message
            </div>
            <p className="mt-1 text-sm text-slate-900">{app.applicantMessage}</p>

            {app.status === 'NEEDS_ACTION' && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(missingTypes.length > 0 ? missingTypes : ['BANK_STATEMENT']).map((dt) => (
                  <label
                    key={dt}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload {DOC_TYPE_LABELS[dt]}
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        reuploadMutation.mutate({
                          applicationId: app.id,
                          docPayload: {
                            docType: dt,
                            fileName: file.name,
                            file,
                            extractedName: app.applicantDetails.fullName,
                            extractedIncome: app.applicantDetails.declaredIncome,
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

      {/* Uploaded Documents Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Submitted Documents ({app.documents?.length || 0} / 4 required)
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {app.documents?.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-500" />
                <div>
                  <div className="font-semibold text-slate-800">{DOC_TYPE_LABELS[doc.docType]}</div>
                  <div className="text-slate-500">{doc.fileName}</div>
                </div>
              </div>
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 border border-slate-200">
                conf {(doc.confidence * 100).toFixed(0)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      <PipelineStepper stages={app.stages} />
    </div>
  );
}
