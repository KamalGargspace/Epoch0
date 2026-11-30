import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Moon, Radio, Sparkles, Sun, UserCog } from 'lucide-react';
import { ROLE_DEFAULT_ROUTE, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const NAV_ITEMS = [
  { to: '/apply', label: 'Apply', roles: ['applicant', 'reviewer', 'admin'] },
  { to: '/applications', label: 'Track', roles: ['applicant', 'reviewer', 'admin'] },
  { to: '/review', label: 'Review Queue', roles: ['reviewer', 'admin'] },
  { to: '/admin', label: 'Insights & Audit', roles: ['reviewer', 'admin'] },
];

const ROLES = [
  { value: 'applicant', label: 'Applicant' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'admin', label: 'Admin' },
];

export function Navbar() {
  const { user, isMockMode, backendStatus, selectDemoRole, toggleMockMode, signOut } = useAuth();
  const { dark, setLightMode, setDarkMode } = useTheme();
  const navigate = useNavigate();

  async function handleRoleChange(e) {
    const nextRole = e.target.value;
    await selectDemoRole(nextRole);
    navigate(ROLE_DEFAULT_ROUTE[nextRole] || '/apply');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src="/loanflow-logo.png"
            alt="LoanFlow Tracker logo"
            className="h-10 w-auto rounded-lg border border-slate-100 bg-white px-1 py-0.5 object-contain"
          />
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-[#0D3166] dark:text-blue-300">
                Northwind Bank
              </span>
              {isMockMode ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  <Sparkles className="h-3 w-3" />
                  Demo
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    backendStatus === 'online'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  <Radio className="h-3 w-3" />
                  {backendStatus === 'online' ? 'Live' : 'Offline'}
                </span>
              )}
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1">
          {user &&
            NAV_ITEMS.filter((item) => item.roles.includes(user.role)).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-[#0D3166] text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:bg-blue-50 hover:text-[#0D3166] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {/* Clear Day / Dark Segmented Toggle */}
          <div
            role="group"
            aria-label="Theme mode"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              onClick={setLightMode}
              aria-label="Day mode"
              aria-pressed={!dark}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                !dark
                  ? 'bg-white text-[#0D3166] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Day
            </button>
            <button
              type="button"
              onClick={setDarkMode}
              aria-label="Dark mode"
              aria-pressed={dark}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                dark
                  ? 'bg-slate-900 text-blue-300 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>

          {isMockMode ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800">
              <UserCog className="h-3.5 w-3.5 text-[#1858A8] dark:text-blue-400" />
              <select
                id="demo-role-switcher"
                aria-label="Demo Role Switcher"
                value={user?.role || 'applicant'}
                onChange={handleRoleChange}
                className="bg-transparent text-xs font-semibold text-[#0D3166] focus:outline-none dark:text-slate-100"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value} className="dark:bg-slate-800">
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => toggleMockMode(true)}
              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#0D3166] hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
            >
              Demo Mode
            </button>
          )}

          {isMockMode && (
            <button
              type="button"
              onClick={() => toggleMockMode(false)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Live API
            </button>
          )}

          {user ? (
            !isMockMode && (
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-[#0D3166] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1858A8] dark:bg-blue-600"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
