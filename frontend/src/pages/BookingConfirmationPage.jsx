import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { getBookingDetail } from '../api/bookings';
import { ErrorState } from '../components/ErrorState';
import { FullPageSpinner } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { parseApiError } from '../utils/errors';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export function BookingConfirmationPage() {
  const { id } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(location.state?.booking || null);
  const [loading, setLoading] = useState(!location.state?.booking);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (booking) return;
    let active = true;
    async function fetchBooking() {
      try {
        const data = await getBookingDetail(id);
        if (active) setBooking(data);
      } catch (err) {
        if (active) setError(parseApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchBooking();
    return () => {
      active = false;
    };
  }, [id, booking]);

  if (loading) return <FullPageSpinner />;
  if (error) return <ErrorState title="Booking not found" message={error.detail} />;
  if (!booking) return null;

  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Booking Confirmed!</h1>
          <p className="mt-1 text-sm text-slate-600">Your seats have been reserved and your itinerary is ready.</p>
          <div className="mt-4 rounded-xl bg-slate-100 px-5 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Booking Reference</span>
            <p className="font-mono text-2xl font-bold tracking-wider text-brand-700">{booking.booking_reference}</p>
          </div>
        </div>

        <div className="mt-6 space-y-4 border-t border-slate-100 pt-6 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Flight</span>
            <span className="font-semibold text-slate-900">
              {booking.flight.airline} · {booking.flight.flight_number}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Route</span>
            <span className="font-semibold text-slate-900">
              {booking.flight.origin_city} ({booking.flight.origin_airport}) → {booking.flight.destination_city} (
              {booking.flight.destination_airport})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Departure</span>
            <span className="font-semibold text-slate-900">{formatDateTime(booking.flight.departure_time)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Seats Reserved</span>
            <span className="font-semibold text-slate-900">{booking.seats_booked}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Payment</span>
            <span className="flex items-center gap-2">
              <StatusBadge status={booking.payment_status} />
              {booking.payment_last4 && (
                <span className="font-mono text-xs text-slate-600">•••• {booking.payment_last4}</span>
              )}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-base">
            <span className="font-semibold text-slate-900">Total Paid</span>
            <span className="font-bold text-slate-900">{formatCurrency(booking.total_price)}</span>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {booking.payment_status === 'Completed' && booking?.status !== 'Cancelled' && (
            <Link
              to={`/booking/${booking.id}/ticket`}
              className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
            >
              View ticket
            </Link>
          )}
          <Link
            to="/my-trips"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Go to My Trips
          </Link>
          <Link
            to="/flights"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Search More Flights
          </Link>
        </div>
      </div>
    </div>
  );
}
