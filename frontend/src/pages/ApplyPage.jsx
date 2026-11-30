import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, Send, Trash2 } from 'lucide-react';
import {
  applicationFormSchema,
  DOC_TYPE_LABELS,
  REQUIRED_DOC_TYPES,
} from '../schemas/applicationSchema';
import { createAndSubmitApplication } from '../api/applications';
import { DemoPresetBar } from '../components/applicant/DemoPresetBar';

const STEPS = [
  { id: 1, title: 'Personal Identity' },
  { id: 2, title: 'Employment & Loan' },
  { id: 3, title: 'Supporting Documents' },
];

export function ApplyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [activePresetId, setActivePresetId] = useState(null);
  const [simulateDuplicate, setSimulateDuplicate] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [submitError, setSubmitError] = useState('');

  const {
    register,
    handleSubmit,
    trigger,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: {
      fullName: '',
      dob: '',
      phone: '',
      taxId: '',
      employerName: '',
      declaredIncome: '',
      loanAmount: '',
      loanPurpose: '',
    },
  });

  const submitMutation = useMutation({
    mutationFn: createAndSubmitApplication,
    onSuccess: (createdApp) => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['review-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      navigate(`/applications/${createdApp.id}`);
    },
    onError: (err) => {
      setSubmitError(err.message || 'Could not submit application');
    },
  });

  function handleSelectPreset(preset) {
    setActivePresetId(preset.id);
    setSimulateDuplicate(Boolean(preset.form.simulateDuplicate));
    reset({
      fullName: preset.form.fullName,
      dob: preset.form.dob,
      phone: preset.form.phone,
      taxId: preset.form.taxId,
      employerName: preset.form.employerName,
      declaredIncome: preset.form.declaredIncome,
      loanAmount: preset.form.loanAmount,
      loanPurpose: preset.form.loanPurpose,
    });
    setDocuments(preset.documents.map((d) => ({ ...d })));
    setSubmitError('');
  }

  function handleFileAttach(docType, event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setDocuments((prev) => [
      ...prev.filter((d) => d.docType !== docType),
      {
        docType,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        file,
        extractedName: undefined,
        confidence: 0.95,
      },
    ]);
  }

  function removeDocument(docType) {
    setDocuments((prev) => prev.filter((d) => d.docType !== docType));
  }

  async function nextStep() {
    const fieldsByStep = {
      1: ['fullName', 'dob', 'phone', 'taxId'],
      2: ['employerName', 'declaredIncome', 'loanAmount', 'loanPurpose'],
    };
    const valid = await trigger(fieldsByStep[step]);
    if (valid) setStep((s) => Math.min(3, s + 1));
  }

  function onSubmit(values) {
    setSubmitError('');
    submitMutation.mutate({
      form: { ...values, simulateDuplicate },
      documents,
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Personal Loan Onboarding Application</h1>
        <p className="mt-1 text-sm text-slate-600">
          Northwind Bank · Complete your details and attach synthetic supporting documents. Missing
          documents are never treated as fraud.
        </p>
      </div>

      <DemoPresetBar activePresetId={activePresetId} onSelectPreset={handleSelectPreset} />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-4">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`flex items-center gap-2 text-sm font-medium ${
                step === s.id ? 'text-bank-blue' : 'text-slate-400'
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  step === s.id
                    ? 'bg-bank-navy text-white'
                    : step > s.id
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {s.id}
              </span>
              <span className="hidden sm:inline">{s.title}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Full Legal Name</label>
                <input
                  {...register('fullName')}
                  placeholder="e.g. Rahul Kumar Sharma"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Date of Birth</label>
                <input
                  type="date"
                  {...register('dob')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.dob && <p className="mt-1 text-xs text-rose-600">{errors.dob.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Phone Number (Synthetic)
                </label>
                <input
                  {...register('phone')}
                  placeholder="+1-555-0144"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-rose-600">{errors.phone.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Tax ID (Stored Masked + Salted Hash Only)
                </label>
                <input
                  {...register('taxId')}
                  placeholder="SYNTH4481K"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.taxId && (
                  <p className="mt-1 text-xs text-rose-600">{errors.taxId.message}</p>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Employer Name</label>
                <input
                  {...register('employerName')}
                  placeholder="Northwind Logistics Ltd"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.employerName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.employerName.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Declared Monthly Net Income ($)
                </label>
                <input
                  type="number"
                  {...register('declaredIncome')}
                  placeholder="5200"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.declaredIncome && (
                  <p className="mt-1 text-xs text-rose-600">{errors.declaredIncome.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Requested Loan Amount ($1,000 – $100,000)
                </label>
                <input
                  type="number"
                  {...register('loanAmount')}
                  placeholder="15000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.loanAmount && (
                  <p className="mt-1 text-xs text-rose-600">{errors.loanAmount.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Loan Purpose</label>
                <input
                  {...register('loanPurpose')}
                  placeholder="Home workspace setup"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {errors.loanPurpose && (
                  <p className="mt-1 text-xs text-rose-600">{errors.loanPurpose.message}</p>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Accepted synthetic files: <strong>PDF, PNG, JPEG</strong> (validated by magic bytes
                on upload).
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {REQUIRED_DOC_TYPES.map((docType) => {
                  const attached = documents.find((d) => d.docType === docType);
                  return (
                    <div
                      key={docType}
                      className={`rounded-lg border p-3.5 ${
                        attached
                          ? 'border-emerald-200 bg-emerald-50/50'
                          : 'border-dashed border-slate-300 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {DOC_TYPE_LABELS[docType]}
                          </div>
                          {attached ? (
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{attached.fileName}</span>
                            </div>
                          ) : (
                            <div className="mt-1 text-xs text-slate-500">Not attached yet</div>
                          )}
                        </div>
                        {attached && (
                          <button
                            type="button"
                            onClick={() => removeDocument(docType)}
                            className="text-slate-400 hover:text-rose-600"
                            title="Remove document"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        <FileUp className="h-3.5 w-3.5" />
                        <span>{attached ? 'Replace file' : 'Upload file'}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) => handleFileAttach(docType, e)}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {submitError}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={nextStep}
                className="inline-flex items-center gap-1.5 rounded-lg bg-bank-navy px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Next Step
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitMutation.isPending ? 'Running 13-Stage Pipeline...' : 'Submit & Verify'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
