import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { CardSkeleton } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useBookings } from '../hooks/useBookings';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { bookings, loading, error, loadBookings } = useBookings();
  const [search, setSearch] = useState({ origin: '', destination: '', date: '' });

  useEffect(() => {
    if (!user?.is_admin_role) {
      loadBookings({ upcoming: true });
    }
  }, [user, loadBookings]);

  if (user?.is_admin_role) {
    return <Navigate to="/admin" replace />;
  }

  function handleQuickSearch(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.origin.trim()) params.set('origin', search.origin.trim().toUpperCase());
    if (search.destination.trim()) params.set('destination', search.destination.trim().toUpperCase());
    if (search.date) params.set('date', search.date);
    navigate(`/flights${params.toString() ? `?${params.toString()}` : ''}`);
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-r from-brand-700 to-brand-600 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">Traveler Dashboard</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Welcome back, {user?.first_name || user?.email}
        </h1>
        <p className="mt-1 text-sm text-brand-100">
          Search upcoming routes, reserve seats instantly, and track live flight updates.
        </p>

        <form onSubmit={handleQuickSearch} className="mt-6 grid grid-cols-1 gap-3 rounded-xl bg-white p-4 text-slate-900 shadow sm:grid-cols-4">
          <input
            type="text"
            maxLength={3}
            placeholder="Origin (e.g. COK)"
            value={search.origin}
            onChange={(e) => setSearch((p) => ({ ...p, origin: e.target.value.toUpperCase() }))}
            aria-label="Origin airport code"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
          />
          <input
            type="text"
            maxLength={3}
            placeholder="Destination (e.g. DXB)"
            value={search.destination}
            onChange={(e) => setSearch((p) => ({ ...p, destination: e.target.value.toUpperCase() }))}
            aria-label="Destination airport code"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
          />
          <input
            type="date"
            value={search.date}
            onChange={(e) => setSearch((p) => ({ ...p, date: e.target.value }))}
            aria-label="Departure date"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            Search Flights
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Your Upcoming Trips</h2>
          <Link to="/my-trips" className="text-sm font-semibold text-brand-600 hover:underline">
            View all trips →
          </Link>
        </div>

        {loading && <CardSkeleton count={2} />}
        {!loading && error && (
          <ErrorState message={error.detail} onRetry={() => loadBookings({ upcoming: true })} />
        )}
        {!loading && !error && bookings.length === 0 && (
          <EmptyState
            title="No upcoming trips yet"
            description="Search available flights to book your next journey."
            action={
              <Link
                to="/flights"
                className="inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Browse flights
              </Link>
            }
          />
        )}
        {!loading && !error && bookings.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bookings.slice(0, 4).map((booking) => (
              <div key={booking.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-brand-700">
                    {booking.booking_reference}
                  </span>
                  <StatusBadge status={booking.flight.status} />
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900">
                  {booking.flight.origin_airport} → {booking.flight.destination_airport}
                </h3>
                <p className="text-xs text-slate-500">
                  {booking.flight.airline} · {booking.flight.flight_number}
                </p>
                <p className="mt-2 text-sm text-slate-700">{formatDateTime(booking.flight.departure_time)}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span>{booking.seats_booked} seat(s)</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(booking.total_price)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
