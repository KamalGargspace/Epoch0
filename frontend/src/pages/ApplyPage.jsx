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
import { createSyntheticPdfFile } from '../api/mocks/presets';
import { DemoPresetBar } from '../components/applicant/DemoPresetBar';

const STEPS = [
  { id: 1, title: '1. About You' },
  { id: 2, title: '2. Income & Loan' },
  { id: 3, title: '3. Documents' },
];

const inputCls =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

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
      full_name: '',
      date_of_birth: '',
      email: '',
      phone: '',
      address: '',
      tax_id: '',
      employer_name: '',
      declared_annual_income: '',
      loan_amount_requested: '',
      loan_purpose: '',
    },
  });

  const submitMutation = useMutation({
    mutationFn: createAndSubmitApplication,
    onSuccess: (createdApp) => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['review-applications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      navigate(`/applications/${createdApp.application_id}`);
    },
    onError: (err) => {
      setSubmitError(err.message || 'Could not submit application');
    },
  });

  function handleSelectPreset(preset) {
    setActivePresetId(preset.id);
    setSimulateDuplicate(Boolean(preset.form.simulateDuplicate));
    reset({ ...preset.form });

    const builtDocs = preset.documents.map((d) => {
      const pdfLines = [
        `Northwind Bank Synthetic ${d.doc_type}`,
        `Name: ${d.extractedName || preset.form.full_name}`,
        d.extractedTaxId ? `Tax ID: ${d.extractedTaxId}` : '',
        d.netPay ? `Gross: ${d.grossPay} Deductions: ${d.deductions} Net: ${d.netPay}` : '',
        d.extractedIncome ? `Annual Credits: ${d.extractedIncome}` : '',
        d.rawSnippet || '',
      ].filter(Boolean);

      return { ...d, file: createSyntheticPdfFile(d.fileName, pdfLines) };
    });

    setDocuments(builtDocs);
    setSubmitError('');
  }

  function handleFileAttach(doc_type, event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setDocuments((prev) => [
      ...prev.filter((d) => d.doc_type !== doc_type),
      {
        doc_type,
        fileName: file.name,
        content_type: file.type || 'application/pdf',
        file,
        confidence: 0.95,
      },
    ]);
  }

  function removeDocument(doc_type) {
    setDocuments((prev) => prev.filter((d) => d.doc_type !== doc_type));
  }

  async function nextStep() {
    const fieldsByStep = {
      1: ['full_name', 'date_of_birth', 'email', 'phone', 'address', 'tax_id'],
      2: ['employer_name', 'declared_annual_income', 'loan_amount_requested', 'loan_purpose'],
    };
    const valid = await trigger(fieldsByStep[step]);
    if (valid) setStep((s) => Math.min(3, s + 1));
  }

  function onSubmit(values) {
    setSubmitError('');
    submitMutation.mutate({ form: { ...values, simulateDuplicate }, documents });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
          Apply for a Personal Loan
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          3 quick steps. If anything is missing or looks different, we ask for clarification instead
          of rejecting automatically.
        </p>
      </div>

      <DemoPresetBar activePresetId={activePresetId} onSelectPreset={handleSelectPreset} />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 grid gap-2 border-b border-slate-100 pb-4 dark:border-slate-800 sm:grid-cols-3">
          {STEPS.map((s) => {
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`rounded-xl border px-4 py-2.5 text-left text-xs font-bold transition ${
                  active
                    ? 'border-[#0D3166] bg-blue-50/70 text-[#0D3166] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                    : completed
                      ? 'border-emerald-200 bg-emerald-50/40 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50/50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400'
                }`}
              >
                {s.title}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Full Legal Name
                </label>
                <input {...register('full_name')} placeholder="e.g. Rahul Kumar Sharma" className={inputCls} />
                {errors.full_name && <p className="mt-1 text-xs text-rose-500">{errors.full_name.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Date of Birth
                </label>
                <input type="date" {...register('date_of_birth')} className={inputCls} />
                {errors.date_of_birth && <p className="mt-1 text-xs text-rose-500">{errors.date_of_birth.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Email Address
                </label>
                <input type="email" {...register('email')} placeholder="rahul@northwind.demo" className={inputCls} />
                {errors.email && <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Phone Number
                </label>
                <input {...register('phone')} placeholder="+1-555-0144" className={inputCls} />
                {errors.phone && <p className="mt-1 text-xs text-rose-500">{errors.phone.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Tax ID (Masked &amp; Hashed)
                </label>
                <input {...register('tax_id')} placeholder="SYNTH4481K" className={inputCls} />
                {errors.tax_id && <p className="mt-1 text-xs text-rose-500">{errors.tax_id.message}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Residential Address
                </label>
                <input {...register('address')} placeholder="108 Cedar Street, Northwind City" className={inputCls} />
                {errors.address && <p className="mt-1 text-xs text-rose-500">{errors.address.message}</p>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Employer Name
                </label>
                <input {...register('employer_name')} placeholder="Northwind Logistics Ltd" className={inputCls} />
                {errors.employer_name && <p className="mt-1 text-xs text-rose-500">{errors.employer_name.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Annual Income ($)
                </label>
                <input type="number" {...register('declared_annual_income')} placeholder="62400" className={inputCls} />
                {errors.declared_annual_income && (
                  <p className="mt-1 text-xs text-rose-500">{errors.declared_annual_income.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Loan Amount Needed ($)
                </label>
                <input type="number" {...register('loan_amount_requested')} placeholder="15000" className={inputCls} />
                {errors.loan_amount_requested && (
                  <p className="mt-1 text-xs text-rose-500">{errors.loan_amount_requested.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Loan Purpose
                </label>
                <input {...register('loan_purpose')} placeholder="Home workspace setup" className={inputCls} />
                {errors.loan_purpose && <p className="mt-1 text-xs text-rose-500">{errors.loan_purpose.message}</p>}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {REQUIRED_DOC_TYPES.map((doc_type) => {
                const attached = documents.find((d) => d.doc_type === doc_type);
                return (
                  <div
                    key={doc_type}
                    className={`rounded-xl border p-4 transition ${
                      attached
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30'
                        : 'border-dashed border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {DOC_TYPE_LABELS[doc_type]}
                        </div>
                        {attached ? (
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{attached.fileName}</span>
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Optional to add later
                          </div>
                        )}
                      </div>
                      {attached && (
                        <button
                          type="button"
                          onClick={() => removeDocument(doc_type)}
                          className="text-slate-400 hover:text-rose-500"
                          title="Remove document"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <FileUp className="h-3.5 w-3.5" />
                      <span>{attached ? 'Change file' : 'Choose file'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={(e) => handleFileAttach(doc_type, e)}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {submitError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              {submitError}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={nextStep}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D3166] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1858A8] dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1858A8] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0D3166] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Send className="h-4 w-4" />
                {submitMutation.isPending ? 'Submitting...' : 'Submit Application'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
