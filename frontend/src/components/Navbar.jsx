import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  function handleLogout() {
    setMobileOpen(false);
    logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const links = isAuthenticated
    ? user?.is_admin_role
      ? [
          { to: '/admin', label: 'Admin Overview', end: true },
          { to: '/admin/users', label: 'Users' },
          { to: '/admin/flights', label: 'Flights' },
          { to: '/flights', label: 'Search Flights' },
        ]
      : [
          { to: '/dashboard', label: 'Dashboard' },
          { to: '/flights', label: 'Search Flights' },
          { to: '/my-trips', label: 'My Trips' },
        ]
    : [
        { to: '/login', label: 'Sign In' },
        { to: '/register', label: 'Create Account' },
      ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to={isAuthenticated ? (user?.is_admin_role ? '/admin' : '/dashboard') : '/login'} className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">AirBooking</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {links.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated && (
            <>
              <div className="text-right">
                <p className="text-sm font-medium text-slate-900">
                  {user?.first_name ? `${user.first_name} ${user.last_name}`.trim() : user?.email}
                </p>
                <p className="text-xs text-slate-500">{user?.is_admin_role ? 'Administrator' : 'Traveler'}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                Sign out
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            {mobileOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={navLinkClass}
              >
                {item.label}
              </NavLink>
            ))}
            {isAuthenticated && (
              <div className="mt-2 border-t border-slate-100 pt-2">
                <p className="px-3 py-1 text-xs text-slate-500">{user?.email}</p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
