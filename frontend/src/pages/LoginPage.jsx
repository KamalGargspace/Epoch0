import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, Sparkles } from 'lucide-react';
import { ROLE_DEFAULT_ROUTE, useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api/client';

export function LoginPage() {
  const { backendStatus, signInWithGoogleToken, selectDemoRole } = useAuth();
  const navigate = useNavigate();
  const [idToken, setIdToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const googleBtnRef = useRef(null);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
  const hasRealClientId = Boolean(clientId) && !clientId.startsWith('your_google_client_id');

  useEffect(() => {
    if (!hasRealClientId || !googleBtnRef.current) return undefined;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id && googleBtnRef.current) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
            try {
              setSubmitting(true);
              setError('');
              const user = await signInWithGoogleToken(response.credential);
              navigate(ROLE_DEFAULT_ROUTE[user.role] || '/apply');
            } catch (err) {
              setError(err.message || 'Google login failed');
            } finally {
              setSubmitting(false);
            }
          },
        });
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
        });
      }
    };
    document.body.appendChild(script);
    return () => {
      if (script.parentNode) script.parentNode.removeChild(script);
    };
  }, [clientId, hasRealClientId, navigate, signInWithGoogleToken]);

  async function handleTokenSubmit(e) {
    e.preventDefault();
    if (!idToken.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const user = await signInWithGoogleToken(idToken.trim());
      navigate(ROLE_DEFAULT_ROUTE[user.role] || '/apply');
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function enterSandbox(role) {
    await selectDemoRole(role);
    navigate(ROLE_DEFAULT_ROUTE[role] || '/apply');
  }

  return (
    <div className="mx-auto mt-6 max-w-lg space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col items-center text-center">
        <img
          src="/loanflow-logo.png"
          alt="LoanFlow Tracker"
          className="h-24 w-auto rounded-xl bg-white p-1.5 object-contain"
        />
        <h1 className="mt-3 text-xl font-bold text-[#0D3166] dark:text-blue-300">
          Northwind Bank · LoanFlow Tracker
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Simple, transparent document checking for personal loans.
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0D3166] dark:text-blue-300">
          <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          Try Demo Mode Instantly
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Choose a role to explore with synthetic sample data:
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            { role: 'applicant', title: 'Applicant', desc: 'Apply & track' },
            { role: 'reviewer', title: 'Reviewer', desc: 'Compare & decide' },
            { role: 'admin', title: 'Admin', desc: 'KPIs & audit' },
          ].map((item) => (
            <button
              key={item.role}
              type="button"
              onClick={() => enterSandbox(item.role)}
              className="rounded-lg border border-blue-200 bg-white p-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500"
            >
              <div className="text-xs font-bold text-[#0D3166] dark:text-blue-300">
                {item.title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Live Server Sign-In
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {API_BASE_URL} · {backendStatus}
          </span>
        </div>

        {hasRealClientId ? (
          <div className="flex justify-center py-1" ref={googleBtnRef} />
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add <code>VITE_GOOGLE_CLIENT_ID</code> in <code>frontend/.env</code> for Google Sign-In.
          </p>
        )}

        <form onSubmit={handleTokenSubmit} className="flex gap-2">
          <input
            value={idToken}
            onChange={(e) => setIdToken(e.target.value)}
            placeholder="Paste Google ID token..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0D3166] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1858A8] disabled:opacity-50 dark:bg-blue-600"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Sign In
          </button>
        </form>
        {error && <p className="text-xs text-rose-500">{error}</p>}
      </div>

      <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        100% synthetic data · Human officers decide
      </div>
    </div>
  );
}
