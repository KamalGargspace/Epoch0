import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PlusCircle, Search } from 'lucide-react';
import { listApplications } from '../api/applications';
import { StatusBadge } from '../components/common/StatusBadge';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'ready_for_credit_review', label: 'Ready' },
  { key: 'needs_action', label: 'Action Needed' },
  { key: 'manual_review', label: 'In Review' },
  { key: 'approved', label: 'Approved' },
];

export function ApplicationsListPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['applications'],
    queryFn: listApplications,
  });

  const filtered = applications.filter((app) => {
    const st = (app.status || '').toLowerCase();
    const matchesStatus = statusFilter === 'ALL' || st === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      app.application_id.toLowerCase().includes(q) ||
      (app.applicant_name || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0D3166] dark:text-blue-300">
            Track Your Applications
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Check application status, uploaded documents, and next steps.
          </p>
        </div>
        <Link
          to="/apply"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0D3166] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1858A8] dark:bg-blue-600"
        >
          <PlusCircle className="h-4 w-4" />
          New Application
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID or name..."
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                statusFilter === st.key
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
                <th className="px-4 py-3">Application</th>
                <th className="px-4 py-3">Documents</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((app) => (
                <tr key={app.application_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {app.applicant_name || app.application_id}
                    </div>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {app.application_id}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-800 dark:text-slate-200">
                      {app.documents_uploaded?.length || 0}
                    </strong>{' '}
                    / 4
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={app.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {new Date(app.submitted_at || app.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/applications/${app.application_id}`}
                      className="text-xs font-semibold text-[#1858A8] hover:underline dark:text-blue-400"
                    >
                      View Progress →
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No applications found.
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
