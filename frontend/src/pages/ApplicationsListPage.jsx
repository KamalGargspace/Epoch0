import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, PlusCircle } from 'lucide-react';
import { listApplications } from '../api/applications';
import { StatusBadge } from '../components/common/StatusBadge';

const STATUS_FILTERS = [
  'ALL',
  'READY_FOR_CREDIT_REVIEW',
  'NEEDS_ACTION',
  'MANUAL_REVIEW',
  'BLOCKED_INELIGIBLE',
];

export function ApplicationsListPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['applications'],
    queryFn: listApplications,
  });

  const filtered = applications.filter((app) => {
    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      app.id.toLowerCase().includes(q) ||
      app.applicantDetails.fullName.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Onboarding Applications</h1>
          <p className="text-sm text-slate-600">
            Track status across all synthetic loan applications or open the 13-stage pipeline.
          </p>
        </div>
        <Link
          to="/apply"
          className="inline-flex items-center gap-2 rounded-lg bg-bank-navy px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <PlusCircle className="h-4 w-4" />
          New Application
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID or applicant name..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                statusFilter === st
                  ? 'bg-bank-navy text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading applications...
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Application ID</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Loan Amount</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                    {app.id}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">
                      {app.applicantDetails.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      Tax ID: {app.applicantDetails.maskedTaxId}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    ${Number(app.applicantDetails.loanAmount).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={app.status} />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/applications/${app.id}`}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      View Status & Pipeline →
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    No applications match the current filter.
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
