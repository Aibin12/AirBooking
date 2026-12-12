import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { approveUser, getAdminStats, getPendingUsers, rejectUser } from '../api/admin';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { CardSkeleton, Spinner } from '../components/Spinner';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { parseApiError } from '../utils/errors';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actingId, setActingId] = useState(null);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, pendingData] = await Promise.all([getAdminStats(), getPendingUsers()]);
      setStats(statsData);
      setPendingUsers(pendingData.results || []);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleApprove(user) {
    setActingId(user.id);
    try {
      await approveUser(user.id);
      toast.success(`Approved ${user.email}`);
      loadDashboard();
    } catch (err) {
      toast.error(parseApiError(err).detail);
    } finally {
      setActingId(null);
    }
  }

  async function handleConfirmReject(e) {
    e.preventDefault();
    if (!rejectTarget) return;
    setActingId(rejectTarget.id);
    try {
      await rejectUser(rejectTarget.id, rejectReason.trim());
      toast.success(`Rejected ${rejectTarget.email}`);
      setRejectTarget(null);
      setRejectReason('');
      loadDashboard();
    } catch (err) {
      toast.error(parseApiError(err).detail);
    } finally {
      setActingId(null);
    }
  }

  if (loading) return <CardSkeleton count={4} />;
  if (error) return <ErrorState title="Could not load admin dashboard" message={error.detail} onRetry={loadDashboard} />;

  const flightEntries = Object.entries(stats?.flights_by_status || {});
  const maxFlightCount = Math.max(1, ...flightEntries.map(([, c]) => c));
  const maxRouteBookings = Math.max(1, ...(stats?.top_routes || []).map((r) => r.bookings_count));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Operations Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Booking revenue, fleet status, and pending traveler approvals.</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/admin/users"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Users
          </Link>
          <Link
            to="/admin/flights"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Manage Flights
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Revenue"
          value={formatCurrency(stats?.total_revenue)}
          subtext="Completed bookings only"
          accent="emerald"
        />
        <StatCard
          label="Total Bookings"
          value={stats?.total_bookings ?? 0}
          subtext={`Completed: ${stats?.bookings_by_payment_status?.Completed ?? 0} · Failed: ${stats?.bookings_by_payment_status?.Failed ?? 0}`}
          accent="brand"
        />
        <StatCard
          label="Avg Seat Occupancy"
          value={`${stats?.average_seat_occupancy_percent ?? 0}%`}
          subtext="Across all scheduled flights"
          accent="slate"
        />
        <StatCard
          label="Pending Approvals"
          value={stats?.pending_users_count ?? 0}
          subtext="Travelers awaiting review"
          accent="amber"
        />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Flights by Status</h2>
          <div className="mt-4 space-y-3">
            {flightEntries.map(([label, count]) => {
              const pct = Math.round((count / maxFlightCount) * 100);
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>{label}</span>
                    <span>{count}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all"
                      style={{ width: `${count > 0 ? Math.max(pct, 6) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Top 5 Routes by Bookings</h2>
          {(stats?.top_routes || []).length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No completed bookings yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {stats.top_routes.map((route) => {
                const pct = Math.round((route.bookings_count / maxRouteBookings) * 100);
                return (
                  <div key={route.route} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {route.route} ({route.origin_city} → {route.destination_city})
                      </span>
                      <span className="text-slate-600">
                        {route.bookings_count} bookings · {formatCurrency(route.revenue)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.max(pct, 8)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Pending User Approvals</h2>
          <Link to="/admin/users" className="text-sm font-semibold text-brand-600 hover:underline">
            View all users →
          </Link>
        </div>

        {pendingUsers.length === 0 ? (
          <EmptyState
            title="All caught up"
            description="There are no pending traveler registrations awaiting approval."
          />
        ) : (
          <div className="space-y-3">
            {pendingUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {u.first_name || u.last_name ? `${u.first_name} ${u.last_name}`.trim() : u.email}
                    </p>
                    <StatusBadge status={u.approval_status} />
                  </div>
                  <p className="text-sm text-slate-600">{u.email}</p>
                  <p className="text-xs text-slate-400">Registered {formatDateTime(u.date_joined)}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actingId === u.id}
                    onClick={() => handleApprove(u)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {actingId === u.id && <Spinner size="sm" className="border-white border-t-transparent" />}
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={actingId === u.id}
                    onClick={() => {
                      setRejectTarget(u);
                      setRejectReason('');
                    }}
                    className="rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.email || 'User'}`}
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <div>
            <label htmlFor="dash-reject-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
              Reason (optional)
            </label>
            <textarea
              id="dash-reject-reason"
              rows={3}
              placeholder="Optional explanation included in the email notification..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actingId === rejectTarget?.id}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
