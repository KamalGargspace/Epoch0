import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, RefreshCw, ShieldCheck, Sliders } from 'lucide-react';
import { fetchAdminDashboard, resetDemoSandbox } from '../api/admin';

export function AdminPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: fetchAdminDashboard,
  });

  const resetMutation = useMutation({
    mutationFn: resetDemoSandbox,
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Admin KPIs & Audit Chain...
      </div>
    );
  }

  const { kpis, auditLogs, chainValid, config } = data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin KPIs & Tamper-Evident Audit</h1>
          <p className="text-sm text-slate-600">
            Northwind Bank onboarding metrics, threshold settings, and cryptographic audit chain.
          </p>
        </div>

        <button
          type="button"
          onClick={() => resetMutation.mutate()}
          disabled={resetMutation.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reset Synthetic Demo Data
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Synthetic Cases</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{kpis.totalApplications}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Auto-Verified Rate</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{kpis.autoVerifiedRate}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Manual Review Queue</div>
          <div className="mt-1 text-2xl font-bold text-indigo-700">{kpis.manualReviewCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">False-Mismatch Reduction</div>
          <div className="mt-1 text-lg font-bold text-slate-900">{kpis.falseMismatchReduction}</div>
        </div>
      </div>

      {/* Threshold Config */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Sliders className="h-4 w-4 text-bank-blue" />
          <h2 className="text-sm font-semibold text-slate-900">Policy & Matching Thresholds</h2>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div className="text-slate-500">Name Match Threshold</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              ≥ {config.matchThreshold}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div className="text-slate-500">Mismatch Threshold</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              &lt; {config.mismatchThreshold}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div className="text-slate-500">Income Tolerance</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              ±{Math.round(config.incomeTolerance * 100)}%
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
            <div className="text-slate-500">Loan Range</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              ${config.minLoan.toLocaleString()}–${config.maxLoan.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Audit Chain Viewer */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-bank-blue" />
            <h2 className="text-sm font-semibold text-slate-900">
              Tamper-Evident Audit Log (`prevHash` → `hash`)
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              chainValid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {chainValid ? 'Hash Chain Verified Intact' : 'Chain Mismatch Detected'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Application</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">prevHash → hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">
                    {log.applicationId}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{log.actorName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-800">{log.action}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {log.prevHash.slice(0, 10)}… →{' '}
                    <span className="font-semibold text-slate-800">{log.hash.slice(0, 10)}…</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
