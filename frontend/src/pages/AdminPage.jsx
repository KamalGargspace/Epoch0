import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { fetchAdminDashboard, resetDemoSandbox } from '../api/admin';
import { useAuth } from '../context/AuthContext';

export function AdminPage() {
  const queryClient = useQueryClient();
  const { isMockMode } = useAuth();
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
      <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading Insights &amp; Audit Trail...
      </div>
    );
  }

  const { total_pending = 0, total_approved = 0, by_status = {}, auditLogs = [] } = data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
            Bank Insights &amp; Audit Trail
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Overview of applications and tamper-evident decision history.
          </p>
        </div>

        {isMockMode && (
          <button
            type="button"
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reset Sample Data
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            In Onboarding Queue
          </div>
          <div className="mt-1 text-2xl font-bold text-[#0D3166] dark:text-blue-300">
            {total_pending}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Approved for Credit
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {total_approved}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Needs Human Review
          </div>
          <div className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-400">
            {by_status.manual_review || 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Waiting on Applicant
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400">
            {by_status.needs_action || 0}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#1858A8] dark:text-blue-400" />
            <h2 className="text-sm font-bold text-[#0D3166] dark:text-blue-300">
              Audit History
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {auditLogs.length} Verified Record(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Application</th>
                <th className="px-4 py-2.5">By</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">Integrity Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500 dark:text-slate-400">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {log.application_id}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                    {log.actor_name || log.actor_id}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                    {log.action.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {(log.prev_hash || '').slice(0, 8)}… →{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {(log.hash || '').slice(0, 8)}…
                    </span>
                  </td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                    No audit records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
