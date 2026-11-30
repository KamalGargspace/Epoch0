import { NavLink, useNavigate } from 'react-router-dom';
import { ShieldCheck, Sparkles, UserCog } from 'lucide-react';
import { ROLE_DEFAULT_ROUTE, useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/apply', label: 'New Application', roles: ['applicant', 'officer', 'admin'] },
  { to: '/applications', label: 'My Applications', roles: ['applicant', 'officer', 'reviewer', 'admin'] },
  { to: '/review', label: 'Review Queue', roles: ['officer', 'reviewer', 'admin'] },
  { to: '/admin', label: 'Admin & Audit', roles: ['admin'] },
];

const ROLES = [
  { value: 'applicant', label: 'Applicant' },
  { value: 'officer', label: 'Onboarding Officer' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'admin', label: 'Admin' },
];

export function Navbar() {
  const { user, isMockMode, selectDemoRole } = useAuth();
  const navigate = useNavigate();

  async function handleRoleChange(e) {
    const nextRole = e.target.value;
    await selectDemoRole(nextRole);
    navigate(ROLE_DEFAULT_ROUTE[nextRole] || '/apply');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-bank-navy text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">
                Northwind Bank · LoanFlow
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 border border-blue-200">
                <Sparkles className="h-3 w-3" />
                Synthetic Sandbox
              </span>
            </div>
            <p className="text-xs text-slate-500">
              AI-Assisted Applicant Verification · Human-in-the-Loop
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1">
          {NAV_ITEMS.filter((item) => !user || item.roles.includes(user.role)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-bank-navy text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <UserCog className="h-4 w-4 text-slate-500" />
            <label htmlFor="demo-role-switcher" className="text-xs font-medium text-slate-600">
              {isMockMode ? 'Demo Role:' : 'Role:'}
            </label>
            <select
              id="demo-role-switcher"
              aria-label="Demo Role Switcher"
              value={user?.role || 'applicant'}
              onChange={handleRoleChange}
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {user && (
            <div className="hidden text-right md:block">
              <div className="text-xs font-semibold text-slate-800">{user.name}</div>
              <div className="text-[11px] text-slate-500">{user.email}</div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
