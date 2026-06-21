import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Briefcase, LogOut, Terminal } from 'lucide-react';
import { usePartnerAuth } from '../contexts/PartnerAuthContext';
import { useEffect } from 'react';

export function ConsoleLayout() {
  const { apiKey, logout } = usePartnerAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!apiKey) navigate('/console', { replace: true });
  }, [apiKey, navigate]);

  if (!apiKey) return null;

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-60 flex-col border-r border-gray-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-gray-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600">
            <Terminal size={16} className="text-white" />
          </div>
          <span className="text-sm font-semibold text-gray-900">Developer Console</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Partner
          </p>
          <ul className="space-y-0.5">
            <li>
              <NavLink
                to="/console/jobs"
                className={({ isActive }) =>
                  [
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                  ].join(' ')
                }
              >
                <Briefcase size={16} />
                My Jobs
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="border-t border-gray-200 px-3 py-3">
          <div className="mb-2 rounded-lg bg-gray-50 px-3 py-2">
            <p className="text-xs font-medium text-gray-400">API Key</p>
            <p className="mt-0.5 truncate font-mono text-xs text-gray-700">{apiKey}</p>
          </div>
          <button
            onClick={() => { logout(); navigate('/console'); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
