import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FormField } from '../components/FormField';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../hooks/useAuth';
import { mapFieldErrors, parseApiError } from '../utils/errors';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [banner, setBanner] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setBanner(null);
  }

  function validate() {
    const errs = {};
    if (!form.email.trim()) errs.email = 'Email address is required.';
    if (!form.password) errs.password = 'Password is required.';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const user = await login({ email: form.email.trim(), password: form.password });
      toast.success(`Welcome back, ${user.first_name || user.email}!`);
      const destination = location.state?.from?.pathname || (user.is_admin_role ? '/admin' : '/dashboard');
      navigate(destination, { replace: true });
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(mapFieldErrors(parsed.errors));
      const variant = parsed.code === 'account_pending' ? 'amber' : 'rose';
      setBanner({ message: parsed.detail, code: parsed.code, variant });
      toast.error(parsed.detail);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to AirBooking</h1>
          <p className="mt-1 text-sm text-slate-500">Access flight search, reservations, and live trip status.</p>
        </div>

        {banner && (
          <div
            role="alert"
            aria-live="polite"
            className={`mb-5 rounded-xl border p-3.5 text-sm ${
              banner.variant === 'amber'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <p className="font-semibold">
              {banner.code === 'account_pending'
                ? 'Approval Pending'
                : banner.code === 'account_rejected'
                  ? 'Account Rejected'
                  : 'Sign-in Failed'}
            </p>
            <p className="mt-0.5">{banner.message}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField id="email" label="Email address" error={fieldErrors.email} required>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </FormField>

          <FormField id="password" label="Password" error={fieldErrors.password} required>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </FormField>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner size="sm" className="border-white border-t-transparent" />}
            <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to AirBooking?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
