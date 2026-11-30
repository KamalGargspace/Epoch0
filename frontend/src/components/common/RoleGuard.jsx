import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function RoleGuard({ allowedRoles, children }) {
  const { user, loading, isMockMode, selectDemoRole } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto h-10 w-10 text-[#1858A8] dark:text-blue-400" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
          Sign In Required
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sign in with Google or try the Demo Mode immediately.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link
            to="/login"
            className="rounded-lg bg-[#0D3166] px-4 py-2 text-sm font-medium text-white hover:bg-[#1858A8] dark:bg-blue-600"
          >
            Go to Sign In
          </Link>
          <button
            type="button"
            onClick={() => selectDemoRole(allowedRoles[0] || 'applicant')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Try Demo ({allowedRoles[0]})
          </button>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const suggestedRole = allowedRoles[0];
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-xl border border-amber-200 bg-white p-6 text-center shadow-sm dark:border-amber-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
          Switch View to Continue
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          This page is for <strong>{allowedRoles.join(' / ')}</strong>. You are viewing as{' '}
          <strong>{user.role}</strong>.
        </p>
        {isMockMode && (
          <button
            type="button"
            onClick={() => selectDemoRole(suggestedRole)}
            className="mt-4 rounded-lg bg-[#0D3166] px-4 py-2 text-sm font-medium text-white hover:bg-[#1858A8] dark:bg-blue-600"
          >
            Switch to {suggestedRole}
          </button>
        )}
      </div>
    );
  }

  return children;
}
