import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { approveUser, getAllUsers, rejectUser } from '../api/admin';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { CardSkeleton } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { parseApiError } from '../utils/errors';
import { formatDateTime } from '../utils/formatters';

export function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actingId, setActingId] = useState(null);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchUsers = useCallback(async (st, q, pg) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAllUsers({ status: st, search: q, page: pg });
      setUsers(data.results || []);
      setPagination({ count: data.count ?? 0, next: data.next, previous: data.previous });
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers(statusFilter, search, page);
  }, [statusFilter, search, page, fetchUsers]);

  async function handleApprove(user) {
    setActingId(user.id);
    try {
      await approveUser(user.id);
      toast.success(`Approved ${user.email}`);
      fetchUsers(statusFilter, search, page);
    } catch (err) {
      toast.error(parseApiError(err).detail);
    } finally {
      setActingId(null);
    }
  }

  async function handleRejectSubmit(e) {
    e.preventDefault();
    if (!rejectTarget) return;
    setActingId(rejectTarget.id);
    try {
      await rejectUser(rejectTarget.id, rejectReason.trim());
      toast.success(`Rejected ${rejectTarget.email}`);
      setRejectTarget(null);
      setRejectReason('');
      fetchUsers(statusFilter, search, page);
    } catch (err) {
      toast.error(parseApiError(err).detail);
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">User Account Management</h1>
        <p className="mt-1 text-sm text-slate-500">Review registrations, approve travelers, or revoke access.</p>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {['', 'Pending', 'Approved', 'Rejected'].map((st) => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st || 'All'}
            </button>
          ))}
        </div>

        <input
          type="search"
          placeholder="Search email or name..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          aria-label="Search users"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none sm:w-64"
        />
      </div>

      {loading && <CardSkeleton count={4} />}
      {!loading && error && (
        <ErrorState message={error.detail} onRetry={() => fetchUsers(statusFilter, search, page)} />
      )}
      {!loading && !error && users.length === 0 && (
        <EmptyState title="No matching users" description="Adjust your status filter or search query." />
      )}

      {!loading && !error && users.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Joined</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">
                        {u.first_name || u.last_name ? `${u.first_name} ${u.last_name}`.trim() : '—'}
                      </p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{u.is_staff ? 'Admin' : 'Traveler'}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={u.approval_status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTime(u.date_joined)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-2">
                        {u.approval_status !== 'Approved' && (
                          <button
                            type="button"
                            disabled={actingId === u.id}
                            onClick={() => handleApprove(u)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {u.approval_status !== 'Rejected' && !u.is_staff && (
                          <button
                            type="button"
                            disabled={actingId === u.id}
                            onClick={() => {
                              setRejectTarget(u);
                              setRejectReason('');
                            }}
                            className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {users.map((u) => (
              <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{u.email}</p>
                    <p className="text-xs text-slate-500">
                      {u.first_name} {u.last_name} · {u.is_staff ? 'Admin' : 'Traveler'}
                    </p>
                  </div>
                  <StatusBadge status={u.approval_status} />
                </div>
                <div className="mt-3 flex gap-2">
                  {u.approval_status !== 'Approved' && (
                    <button
                      type="button"
                      disabled={actingId === u.id}
                      onClick={() => handleApprove(u)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve
                    </button>
                  )}
                  {u.approval_status !== 'Rejected' && !u.is_staff && (
                    <button
                      type="button"
                      disabled={actingId === u.id}
                      onClick={() => {
                        setRejectTarget(u);
                        setRejectReason('');
                      }}
                      className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700"
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {(pagination.previous || pagination.next) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!pagination.previous || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-sm text-slate-500">
            Page {page} ({pagination.count} total)
          </span>
          <button
            type="button"
            disabled={!pagination.next || loading}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.email || 'User'}`}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label htmlFor="users-reject-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
              Reason (optional)
            </label>
            <textarea
              id="users-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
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
