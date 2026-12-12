import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createBooking } from '../api/bookings';
import { getFlightDetail, getFlightLiveStatus } from '../api/flights';
import { ErrorState } from '../components/ErrorState';
import { PaymentModal } from '../components/PaymentModal';
import { SeatStepper } from '../components/SeatStepper';
import { FullPageSpinner } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { mapFieldErrors, parseApiError } from '../utils/errors';
import { formatCurrency, formatDateTime, formatDuration } from '../utils/formatters';

const BOOKABLE_STATUSES = new Set(['On-time', 'Delayed', 'Boarding']);

export function FlightDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [flight, setFlight] = useState(null);
  const [liveStatus, setLiveStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [seatsBooked, setSeatsBooked] = useState(1);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentApiError, setPaymentApiError] = useState('');
  const [paymentFieldErrors, setPaymentFieldErrors] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [flightData, statusData] = await Promise.all([
        getFlightDetail(id),
        getFlightLiveStatus(id).catch(() => null),
      ]);
      setFlight(flightData);
      setLiveStatus(statusData);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleBookingSubmit(paymentPayload) {
    setSubmitting(true);
    setPaymentApiError('');
    setPaymentFieldErrors({});
    try {
      const booking = await createBooking({
        flight: flight.id,
        seats_booked: seatsBooked,
        payment: paymentPayload,
      });
      setPaymentModalOpen(false);
      toast.success(`Booking confirmed! Reference ${booking.booking_reference}`);
      navigate(`/booking/confirmation/${booking.id}`, { state: { booking } });
    } catch (err) {
      const parsed = parseApiError(err);
      setPaymentApiError(parsed.detail);
      setPaymentFieldErrors(mapFieldErrors(parsed.errors));
      toast.error(parsed.detail);
      if (parsed.code === 'insufficient_seats' || parsed.code === 'flight_unavailable') {
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <FullPageSpinner />;
  if (error) return <ErrorState title="Unable to load flight" message={error.detail} onRetry={loadData} />;
  if (!flight) return null;

  const isFuture = new Date(flight.departure_time).getTime() > Date.now();
  const isBookable =
    BOOKABLE_STATUSES.has(flight.status) && flight.available_seats > 0 && isFuture;

  return (
    <div className="space-y-6">
      <Link to="/flights" className="inline-flex items-center text-sm font-medium text-brand-600 hover:underline">
        ← Back to flights
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-sm font-semibold text-brand-700">{flight.airline}</p>
                <h1 className="text-2xl font-bold text-slate-900">
                  {flight.origin_city} ({flight.origin_airport}) → {flight.destination_city} ({flight.destination_airport})
                </h1>
              </div>
              <StatusBadge
                status={flight.status}
                extra={flight.status === 'Delayed' && flight.delay_minutes ? `${flight.delay_minutes}m` : null}
              />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Departure</p>
                <p className="mt-1 text-base font-bold text-slate-900">{formatDateTime(flight.departure_time)}</p>
                <p className="text-xs text-slate-500">
                  {flight.origin_city} ({flight.origin_airport})
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Duration &amp; Flight</p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatDuration(flight.departure_time, flight.arrival_time)}
                </p>
                <p className="font-mono text-xs text-slate-500">{flight.flight_number}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Arrival</p>
                <p className="mt-1 text-base font-bold text-slate-900">{formatDateTime(flight.arrival_time)}</p>
                <p className="text-xs text-slate-500">
                  {flight.destination_city} ({flight.destination_airport})
                </p>
              </div>
            </div>
          </div>

          {liveStatus && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Live Operations Telemetry</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    liveStatus.is_live
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {liveStatus.is_live ? `Live (${liveStatus.source})` : 'Simulated'}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="font-semibold text-slate-900">{liveStatus.status}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Delay</p>
                  <p className="font-semibold text-slate-900">
                    {liveStatus.delay_minutes != null ? `${liveStatus.delay_minutes} min` : 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Altitude</p>
                  <p className="font-semibold text-slate-900">
                    {liveStatus.altitude != null ? `${Math.round(liveStatus.altitude)} m` : 'On ground / N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Speed</p>
                  <p className="font-semibold text-slate-900">
                    {liveStatus.speed != null ? `${Math.round(liveStatus.speed)} km/h` : 'N/A'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-24 lg:self-start">
          <div className="mb-4 flex items-baseline justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Fare per seat</p>
              <p className="text-3xl font-bold text-slate-900">{formatCurrency(flight.price)}</p>
            </div>
            <span className="text-sm font-medium text-slate-600">{flight.available_seats} seats left</span>
          </div>

          {isBookable ? (
            <div className="space-y-4">
              <SeatStepper
                value={seatsBooked}
                onChange={setSeatsBooked}
                availableSeats={flight.available_seats}
                unitPrice={flight.price}
              />
              <button
                type="button"
                onClick={() => {
                  setPaymentApiError('');
                  setPaymentFieldErrors({});
                  setPaymentModalOpen(true);
                }}
                className="w-full rounded-lg bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
              >
                Continue to Payment
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              {flight.status === 'Cancelled'
                ? 'This flight has been cancelled and cannot be booked.'
                : flight.available_seats <= 0
                  ? 'No seats are currently available on this flight.'
                  : 'This flight is no longer open for booking.'}
            </div>
          )}
        </aside>
      </div>

      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onSubmit={handleBookingSubmit}
        flight={flight}
        seatsBooked={seatsBooked}
        submitting={submitting}
        apiError={paymentApiError}
        fieldErrors={paymentFieldErrors}
      />
    </div>
  );
}
