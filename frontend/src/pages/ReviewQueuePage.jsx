import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Search } from 'lucide-react';
import { listReviewApplications } from '../api/reviews';
import { StatusBadge } from '../components/common/StatusBadge';

const QUEUE_FILTERS = [
  { key: 'ALL', label: 'All Cases' },
  { key: 'submitted', label: 'New' },
  { key: 'manual_review', label: 'Needs Review' },
  { key: 'needs_action', label: 'Waiting on Applicant' },
  { key: 'ready_for_credit_review', label: 'Ready' },
];

export function ReviewQueuePage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['review-applications', filter],
    queryFn: () => listReviewApplications(filter),
  });

  const filtered = applications.filter((a) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      a.application_id.toLowerCase().includes(q) ||
      (a.applicant_name || '').toLowerCase().includes(q) ||
      (a.applicant_email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
            Reviewer Desk &amp; Case Queue
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Open any case to verify documents and record your decision.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0D3166] dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
          <ClipboardCheck className="h-4 w-4 text-[#1858A8] dark:text-blue-400" />
          {applications.length} Case(s)
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, or email..."
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUEUE_FILTERS.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setFilter(st.key)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                filter === st.key
                  ? 'bg-[#0D3166] text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-700 hover:bg-blue-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading...
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Loan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Checks</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((app) => (
                <tr key={app.application_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {app.applicant_name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {app.applicant_email} · <span className="font-mono">{app.application_id}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                    ${Number(app.loan_amount || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={app.status} />
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {app.has_report ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Report Ready
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Not Run Yet</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/review/${app.application_id}`}
                      className="rounded-lg bg-[#0D3166] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1858A8] dark:bg-blue-600"
                    >
                      Review Case →
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No cases found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
