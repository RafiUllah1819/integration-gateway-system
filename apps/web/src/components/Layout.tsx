import { NavLink, Outlet, Link } from 'react-router-dom';
import { Users, Briefcase, Zap, PlusCircle, Terminal } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/partners',   label: 'Partners',   Icon: Users },
  { to: '/jobs',       label: 'Jobs',       Icon: Briefcase },
  { to: '/submit-job', label: 'Submit Job', Icon: PlusCircle },
];

export function Layout() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="flex w-60 flex-col border-r border-gray-200 bg-white">
        {/* Logo */}
        <div className="flex h-16 items-center gap-2.5 border-b border-gray-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
            <Zap size={16} className="text-white" />
          </div>
          <span className="text-sm font-semibold text-gray-900">Integration Gateway</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Admin
          </p>
          <ul className="space-y-0.5">
            {NAV_ITEMS.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    [
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                    ].join(' ')
                  }
                >
                  <Icon size={16} />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Footer — link to partner console */}
        <div className="border-t border-gray-200 px-5 py-3">
          <p className="mb-2 text-xs text-gray-400">Admin Dashboard</p>
          <Link
            to="/console"
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <Terminal size={12} />
            Developer Console →
          </Link>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
