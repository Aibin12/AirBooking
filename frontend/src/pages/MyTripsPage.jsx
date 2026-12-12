import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFlightLiveStatus } from '../api/flights';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { CardSkeleton } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { useBookings } from '../hooks/useBookings';
import { formatCurrency, formatDateTime, formatDuration } from '../utils/formatters';

function TripLiveBadge({ flightId, fallbackStatus, fallbackDelay }) {
  const [live, setLive] = useState(null);

  const pollStatus = useCallback(async () => {
    if (document.hidden) return;
    try {
      const data = await getFlightLiveStatus(flightId);
      setLive(data);
    } catch {
      // Keep fallback status silently if polling fails
    }
  }, [flightId]);

  useEffect(() => {
    pollStatus();
    const intervalId = window.setInterval(pollStatus, 60000);
    function handleVisibility() {
      if (!document.hidden) pollStatus();
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [pollStatus]);

  const currentStatus = live?.status || fallbackStatus;
  const delay = live ? live.delay_minutes : fallbackDelay;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge
        status={currentStatus}
        extra={currentStatus === 'Delayed' && delay ? `${delay}m` : null}
      />
      {live && (
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            live.is_live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {live.is_live ? 'Live' : 'Simulated'}
        </span>
      )}
    </div>
  );
}

export function MyTripsPage() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const { bookings, pagination, loading, error, loadBookings } = useBookings();

  const fetchTab = useCallback(
    (selectedTab, selectedPage) => {
      loadBookings({
        upcoming: selectedTab === 'upcoming' ? 'true' : 'false',
        page: selectedPage,
      });
    },
    [loadBookings]
  );

  useEffect(() => {
    fetchTab(tab, page);
  }, [tab, page, fetchTab]);

  function switchTab(nextTab) {
    setTab(nextTab);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Trips</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your reservations and live flight status (auto-refreshes every 60s).
          </p>
        </div>
        <Link
          to="/flights"
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Book a Flight
        </Link>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upcoming'}
          onClick={() => switchTab('upcoming')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'upcoming' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Upcoming
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'past'}
          onClick={() => switchTab('past')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'past' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Past
        </button>
      </div>

      {loading && <CardSkeleton count={3} />}
      {!loading && error && (
        <ErrorState
          title="Could not load your trips"
          message={error.detail}
          onRetry={() => fetchTab(tab, page)}
        />
      )}
      {!loading && !error && bookings.length === 0 && (
        <EmptyState
          title={tab === 'upcoming' ? 'No upcoming trips' : 'No past trips'}
          description={
            tab === 'upcoming'
              ? 'Ready for takeoff? Search upcoming flights to reserve your seat.'
              : 'Completed past flights will appear here.'
          }
          action={
            tab === 'upcoming' && (
              <Link
                to="/flights"
                className="inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Search Flights
              </Link>
            )
          }
        />
      )}

      {!loading && !error && bookings.length > 0 && (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <article key={booking.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-brand-50 px-2.5 py-0.5 font-mono text-xs font-bold text-brand-700">
                      {booking.booking_reference}
                    </span>
                    <StatusBadge status={booking.payment_status} />
                    {booking.payment_last4 && (
                      <span className="font-mono text-xs text-slate-500">•••• {booking.payment_last4}</span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">
                    {booking.flight.origin_city} ({booking.flight.origin_airport}) →{' '}
                    {booking.flight.destination_city} ({booking.flight.destination_airport})
                  </h2>

                  <p className="text-sm text-slate-600">
                    {booking.flight.airline} · <span className="font-mono">{booking.flight.flight_number}</span> ·{' '}
                    {formatDuration(booking.flight.departure_time, booking.flight.arrival_time)}
                  </p>

                  <p className="text-xs text-slate-500">
                    Departure: <span className="font-medium text-slate-700">{formatDateTime(booking.flight.departure_time)}</span>
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 border-t border-slate-100 pt-3 sm:items-end sm:border-t-0 sm:pt-0">
                  <TripLiveBadge
                    flightId={booking.flight.id}
                    fallbackStatus={booking.flight.status}
                    fallbackDelay={booking.flight.delay_minutes}
                  />
                  <p className="text-lg font-bold text-slate-900">{formatCurrency(booking.total_price)}</p>
                  <p className="text-xs text-slate-500">{booking.seats_booked} seat(s) reserved</p>
                  <div className="flex flex-wrap items-center gap-3">
                    {booking.payment_status === 'Completed' && booking?.status !== 'Cancelled' && (
                      <Link
                        to={`/booking/${booking.id}/ticket`}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                      >
                        View ticket
                      </Link>
                    )}
                    <Link
                      to={`/flights/${booking.flight.id}`}
                      className="text-xs font-semibold text-brand-600 hover:underline"
                    >
                      Flight details →
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {(pagination.previous || pagination.next) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!pagination.previous || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-sm text-slate-500">Page {page}</span>
          <button
            type="button"
            disabled={!pagination.next || loading}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
