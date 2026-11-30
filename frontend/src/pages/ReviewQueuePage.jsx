import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Search } from 'lucide-react';
import { listReviewTasks } from '../api/reviews';
import { RiskBadge, StatusBadge } from '../components/common/StatusBadge';

export function ReviewQueuePage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['review-tasks'],
    queryFn: listReviewTasks,
  });

  const filtered = tasks.filter((t) => {
    const matchesStatus = filter === 'ALL' || t.taskStatus === filter || t.appStatus === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.applicationId.toLowerCase().includes(q) ||
      t.applicantName.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reviewer & Officer Queue</h1>
          <p className="text-sm text-slate-600">
            Cases routed for human verification (ambiguous names, duplicate Tax IDs, or injection
            flags).
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800">
          <ClipboardCheck className="h-4 w-4" />
          {tasks.filter((t) => t.taskStatus === 'PENDING').length} Pending Manual Review
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by App ID or applicant..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'PENDING', 'RESOLVED', 'NEEDS_ACTION'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                filter === st
                  ? 'bg-bank-navy text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading review queue...
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Case / App ID</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Top Risk Indicators</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => (
                <tr key={t.applicationId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                    <div>{t.applicationId}</div>
                    <div className="text-[11px] font-normal text-slate-400">{t.taskId}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{t.applicantName}</div>
                    <div className="text-xs text-slate-500">
                      ${Number(t.loanAmount).toLocaleString()}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={t.appStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {t.riskIndicators?.slice(0, 2).map((ri, idx) => (
                        <div key={idx} className="flex items-center gap-1">
                          <RiskBadge severity={ri.severity} />
                          <span className="text-xs text-slate-600">{ri.code}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/review/${t.taskId}`}
                      className="rounded-md bg-bank-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Case Compare →
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    No cases in this review filter.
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
