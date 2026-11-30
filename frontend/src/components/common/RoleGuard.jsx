import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function RoleGuard({ allowedRoles, children }) {
  const { user, loading, selectDemoRole } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
        Loading workspace permissions...
      </div>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    const suggestedRole = allowedRoles[0];
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-xl border border-amber-200 bg-white p-6 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Role Switch Required</h2>
        <p className="mt-1 text-sm text-slate-600">
          This screen is restricted to <strong>{allowedRoles.join(' / ')}</strong> roles. You are
          currently viewing as <strong>{user?.role || 'guest'}</strong>.
        </p>
        <button
          type="button"
          onClick={() => selectDemoRole(suggestedRole)}
          className="mt-4 rounded-lg bg-bank-navy px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Switch to {suggestedRole} role
        </button>
      </div>
    );
  }

  return children;
}
