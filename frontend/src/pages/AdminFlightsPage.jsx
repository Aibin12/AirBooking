import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  createAdminFlight,
  deleteAdminFlight,
  getAdminFlights,
  updateAdminFlight,
  updateAdminFlightStatus,
} from '../api/admin';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FormField } from '../components/FormField';
import { Modal } from '../components/Modal';
import { CardSkeleton, Spinner } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { mapFieldErrors, parseApiError } from '../utils/errors';
import { formatCurrency, formatDateTime, toDatetimeLocalValue } from '../utils/formatters';

const FLIGHT_STATUSES = ['On-time', 'Delayed', 'Boarding', 'Departed', 'Arrived', 'Cancelled'];

const EMPTY_FLIGHT_FORM = {
  flight_number: '',
  airline: '',
  origin_airport: '',
  destination_airport: '',
  origin_city: '',
  destination_city: '',
  departure_time: '',
  arrival_time: '',
  price: '',
  total_seats: '120',
  available_seats: '120',
  callsign: '',
  icao24: '',
};

export function AdminFlightsPage() {
  const [flights, setFlights] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFlight, setEditingFlight] = useState(null);
  const [form, setForm] = useState(EMPTY_FLIGHT_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [delayTarget, setDelayTarget] = useState(null);
  const [delayMinutes, setDelayMinutes] = useState('30');

  const loadFlights = useCallback(async (q, st, pg) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminFlights({ search: q, status: st, page: pg });
      setFlights(data.results || []);
      setPagination({ count: data.count ?? 0, next: data.next, previous: data.previous });
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFlights(search, statusFilter, page);
  }, [search, statusFilter, page, loadFlights]);

  function openCreateModal() {
    setEditingFlight(null);
    setForm(EMPTY_FLIGHT_FORM);
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEditModal(flight) {
    setEditingFlight(flight);
    setForm({
      flight_number: flight.flight_number,
      airline: flight.airline,
      origin_airport: flight.origin_airport,
      destination_airport: flight.destination_airport,
      origin_city: flight.origin_city,
      destination_city: flight.destination_city,
      departure_time: toDatetimeLocalValue(flight.departure_time),
      arrival_time: toDatetimeLocalValue(flight.arrival_time),
      price: String(flight.price),
      total_seats: String(flight.total_seats),
      available_seats: String(flight.available_seats),
      callsign: flight.callsign || '',
      icao24: flight.icao24 || '',
    });
    setFieldErrors({});
    setModalOpen(true);
  }

  async function handleSaveFlight(e) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const payload = {
      flight_number: form.flight_number.trim().toUpperCase(),
      airline: form.airline.trim(),
      origin_airport: form.origin_airport.trim().toUpperCase(),
      destination_airport: form.destination_airport.trim().toUpperCase(),
      origin_city: form.origin_city.trim(),
      destination_city: form.destination_city.trim(),
      departure_time: form.departure_time ? new Date(form.departure_time).toISOString() : '',
      arrival_time: form.arrival_time ? new Date(form.arrival_time).toISOString() : '',
      price: form.price,
      total_seats: Number(form.total_seats),
      available_seats: Number(form.available_seats),
      callsign: form.callsign.trim(),
      icao24: form.icao24.trim(),
    };

    try {
      if (editingFlight) {
        await updateAdminFlight(editingFlight.id, payload);
        toast.success(`Updated flight ${payload.flight_number}`);
      } else {
        await createAdminFlight(payload);
        toast.success(`Created flight ${payload.flight_number}`);
      }
      setModalOpen(false);
      loadFlights(search, statusFilter, page);
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(mapFieldErrors(parsed.errors));
      toast.error(parsed.detail);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(flight, nextStatus) {
    if (nextStatus === 'Delayed') {
      setDelayTarget(flight);
      setDelayMinutes(String(flight.delay_minutes || 30));
      return;
    }
    try {
      await updateAdminFlightStatus(flight.id, { status: nextStatus, delay_minutes: null });
      toast.success(`${flight.flight_number} marked ${nextStatus}`);
      loadFlights(search, statusFilter, page);
    } catch (err) {
      toast.error(parseApiError(err).detail);
    }
  }

  async function handleDelaySubmit(e) {
    e.preventDefault();
    if (!delayTarget) return;
    try {
      await updateAdminFlightStatus(delayTarget.id, {
        status: 'Delayed',
        delay_minutes: Number(delayMinutes),
      });
      toast.success(`${delayTarget.flight_number} marked Delayed (${delayMinutes}m)`);
      setDelayTarget(null);
      loadFlights(search, statusFilter, page);
    } catch (err) {
      toast.error(parseApiError(err).detail);
    }
  }

  async function handleDelete(flight) {
    if (!window.confirm(`Delete flight ${flight.flight_number}?`)) return;
    try {
      await deleteAdminFlight(flight.id);
      toast.success(`Deleted ${flight.flight_number}`);
      loadFlights(search, statusFilter, page);
    } catch (err) {
      toast.error(parseApiError(err).detail);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Flight Management</h1>
          <p className="mt-1 text-sm text-slate-500">Create routes, edit fares and seats, and update live statuses.</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          + Create Flight
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none sm:w-48"
        >
          <option value="">All statuses</option>
          {FLIGHT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <input
          type="search"
          placeholder="Search flight #, airline, airport..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          aria-label="Search flights"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none sm:w-72"
        />
      </div>

      {loading && <CardSkeleton count={4} />}
      {!loading && error && (
        <ErrorState message={error.detail} onRetry={() => loadFlights(search, statusFilter, page)} />
      )}
      {!loading && !error && flights.length === 0 && (
        <EmptyState title="No flights found" description="Try another filter or create a new flight." />
      )}

      {!loading && !error && flights.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Flight</th>
                  <th className="px-4 py-3.5">Route</th>
                  <th className="px-4 py-3.5">Departure</th>
                  <th className="px-4 py-3.5">Price</th>
                  <th className="px-4 py-3.5">Seats</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flights.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5">
                      <p className="font-mono font-bold text-slate-900">{f.flight_number}</p>
                      <p className="text-xs text-slate-500">{f.airline}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">
                        {f.origin_airport} → {f.destination_airport}
                      </p>
                      <p className="text-xs text-slate-500">
                        {f.origin_city} → {f.destination_city}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{formatDateTime(f.departure_time)}</td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900">{formatCurrency(f.price)}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {f.available_seats} / {f.total_seats}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          status={f.status}
                          extra={f.status === 'Delayed' && f.delay_minutes ? `${f.delay_minutes}m` : null}
                        />
                        <select
                          aria-label={`Change status for ${f.flight_number}`}
                          value={f.status}
                          onChange={(e) => handleStatusChange(f, e.target.value)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-brand-600 focus:outline-none"
                        >
                          {FLIGHT_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(f)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(f)}
                          className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 lg:hidden">
            {flights.map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{f.flight_number}</span>
                    <span className="ml-2 text-xs text-slate-500">{f.airline}</span>
                  </div>
                  <StatusBadge status={f.status} />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {f.origin_airport} → {f.destination_airport} · {formatCurrency(f.price)}
                </p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(f.departure_time)} · {f.available_seats}/{f.total_seats} seats
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Change status for ${f.flight_number}`}
                    value={f.status}
                    onChange={(e) => handleStatusChange(f, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {FLIGHT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => openEditModal(f)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(f)}
                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700"
                  >
                    Delete
                  </button>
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
            Page {page} ({pagination.count} flights)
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
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingFlight ? `Edit ${editingFlight.flight_number}` : 'Create New Flight'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveFlight} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="af-num" label="Flight Number" error={fieldErrors.flight_number} required>
              <input
                id="af-num"
                type="text"
                required
                placeholder="AB401"
                value={form.flight_number}
                onChange={(e) => setForm((p) => ({ ...p, flight_number: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </FormField>
            <FormField id="af-airline" label="Airline" error={fieldErrors.airline} required>
              <input
                id="af-airline"
                type="text"
                required
                placeholder="AirBooking"
                value={form.airline}
                onChange={(e) => setForm((p) => ({ ...p, airline: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="af-orig" label="Origin IATA (3 letters)" error={fieldErrors.origin_airport} required>
              <input
                id="af-orig"
                type="text"
                required
                maxLength={3}
                placeholder="COK"
                value={form.origin_airport}
                onChange={(e) => setForm((p) => ({ ...p, origin_airport: e.target.value.toUpperCase() }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </FormField>
            <FormField id="af-orig-city" label="Origin City" error={fieldErrors.origin_city} required>
              <input
                id="af-orig-city"
                type="text"
                required
                placeholder="Kochi"
                value={form.origin_city}
                onChange={(e) => setForm((p) => ({ ...p, origin_city: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="af-dest" label="Destination IATA (3 letters)" error={fieldErrors.destination_airport} required>
              <input
                id="af-dest"
                type="text"
                required
                maxLength={3}
                placeholder="DXB"
                value={form.destination_airport}
                onChange={(e) => setForm((p) => ({ ...p, destination_airport: e.target.value.toUpperCase() }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </FormField>
            <FormField id="af-dest-city" label="Destination City" error={fieldErrors.destination_city} required>
              <input
                id="af-dest-city"
                type="text"
                required
                placeholder="Dubai"
                value={form.destination_city}
                onChange={(e) => setForm((p) => ({ ...p, destination_city: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="af-dep" label="Departure Time" error={fieldErrors.departure_time} required>
              <input
                id="af-dep"
                type="datetime-local"
                required
                value={form.departure_time}
                onChange={(e) => setForm((p) => ({ ...p, departure_time: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="af-arr" label="Arrival Time" error={fieldErrors.arrival_time} required>
              <input
                id="af-arr"
                type="datetime-local"
                required
                value={form.arrival_time}
                onChange={(e) => setForm((p) => ({ ...p, arrival_time: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField id="af-price" label="Price (INR)" error={fieldErrors.price} required>
              <input
                id="af-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={form.price}
                onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="af-total" label="Total Seats" error={fieldErrors.total_seats} required>
              <input
                id="af-total"
                type="number"
                min="1"
                required
                value={form.total_seats}
                onChange={(e) => setForm((p) => ({ ...p, total_seats: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="af-avail" label="Available Seats" error={fieldErrors.available_seats} required>
              <input
                id="af-avail"
                type="number"
                min="0"
                required
                value={form.available_seats}
                onChange={(e) => setForm((p) => ({ ...p, available_seats: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving && <Spinner size="sm" className="border-white border-t-transparent" />}
              <span>{editingFlight ? 'Save Changes' : 'Create Flight'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(delayTarget)}
        onClose={() => setDelayTarget(null)}
        title={`Set Delay for ${delayTarget?.flight_number || ''}`}
      >
        <form onSubmit={handleDelaySubmit} className="space-y-4">
          <FormField id="delay-mins" label="Delay Minutes" required>
            <input
              id="delay-mins"
              type="number"
              min="1"
              max="2880"
              required
              value={delayMinutes}
              onChange={(e) => setDelayMinutes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDelayTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Update Status
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
