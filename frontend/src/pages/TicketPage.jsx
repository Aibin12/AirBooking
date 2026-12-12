import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { getBookingDetail } from '../api/bookings';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { BoardingPass } from '../components/ticket/BoardingPass';
import { useAuth } from '../hooks/useAuth';
import { parseApiError } from '../utils/errors';

function TicketSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="h-9 w-48 animate-pulse rounded-lg bg-slate-200" />
      <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-16 bg-slate-200" />
        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div className="space-y-4 md:col-span-2">
            <div className="h-10 w-2/3 rounded bg-slate-200" />
            <div className="h-16 rounded-xl bg-slate-100" />
            <div className="h-8 w-full rounded bg-slate-100" />
          </div>
          <div className="flex items-center justify-center">
            <div className="h-36 w-36 rounded-xl bg-slate-200" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TicketPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBooking = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getBookingDetail(id);
      setBooking(data);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  useEffect(() => {
    if (!booking?.booking_reference) return undefined;
    const previousTitle = document.title;
    document.title = `E-Ticket ${booking.booking_reference}`;
    return () => {
      document.title = previousTitle;
    };
  }, [booking?.booking_reference]);

  function handlePrint() {
    toast.success('Ticket ready to print');
    window.print();
  }

  if (loading) return <TicketSkeleton />;

  if (error?.status === 404) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title="Ticket not found"
          description="This e-ticket does not exist or you do not have permission to view it."
          action={
            <Link
              to="/my-trips"
              className="inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
            >
              Back to My Trips
            </Link>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <ErrorState
          title="Unable to load e-ticket"
          message={error.detail}
          onRetry={loadBooking}
        />
      </div>
    );
  }

  if (!booking) return null;

  const passengerName =
    [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim() ||
    user?.email ||
    'Traveler';
  const canPrint = booking.payment_status === 'Completed' && booking?.status !== 'Cancelled';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/my-trips"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
        >
          ← Back to My Trips
        </Link>

        {canPrint && (
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z"
              />
            </svg>
            <span>Print / Save as PDF</span>
          </button>
        )}
      </div>

      <BoardingPass booking={booking} passengerName={passengerName} />
    </div>
  );
}
