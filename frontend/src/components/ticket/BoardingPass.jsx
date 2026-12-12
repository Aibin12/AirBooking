import { QRCodeSVG } from 'qrcode.react';
import { formatCurrency, formatDateTime, formatDuration } from '../../utils/formatters';
import { StatusBadge } from '../StatusBadge';

function QrStub({ bookingReference, paymentStatus, isCancelledBooking }) {
  const isPaymentComplete = paymentStatus === 'Completed';
  const showQr = isPaymentComplete && !isCancelledBooking;

  return (
    <div className="relative flex flex-col items-center justify-between border-t-2 border-dashed border-slate-300 bg-slate-50/70 p-6 md:w-72 md:shrink-0 md:border-l-2 md:border-t-0 print:bg-white">
      <span
        aria-hidden="true"
        className="hidden md:block absolute -left-3 -top-3 h-6 w-6 rounded-full border border-slate-200 bg-slate-50 print:hidden"
      />
      <span
        aria-hidden="true"
        className="hidden md:block absolute -bottom-3 -left-3 h-6 w-6 rounded-full border border-slate-200 bg-slate-50 print:hidden"
      />

      <div className="w-full text-center">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
          Boarding Pass Stub
        </p>
        <p className="mt-1 font-mono text-xl font-bold tracking-wider text-brand-700 sm:text-2xl">
          {bookingReference}
        </p>
      </div>

      <div className="my-5 flex flex-col items-center justify-center">
        {showQr ? (
          <div
            role="img"
            aria-label={`QR code for booking ${bookingReference}`}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm print:shadow-none"
          >
            <QRCodeSVG
              value={bookingReference}
              size={140}
              level="M"
              bgColor="#ffffff"
              fgColor="#0f172a"
              title={`QR code for booking ${bookingReference}`}
            />
            <span className="sr-only">QR code for booking {bookingReference}</span>
          </div>
        ) : (
          <div
            role="status"
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center"
          >
            <p className="text-xs font-semibold text-amber-900">
              {isCancelledBooking
                ? 'Ticket voided (Booking cancelled)'
                : 'This booking has no valid ticket'}
            </p>
            <StatusBadge status={isCancelledBooking ? 'Cancelled' : paymentStatus} />
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-slate-500">
        {showQr ? 'Scan reference at check-in & gate' : 'Not valid for boarding'}
      </p>
    </div>
  );
}

export function BoardingPass({ booking, passengerName }) {
  const { flight } = booking;
  const isBookingCancelled = booking?.status === 'Cancelled';
  const isFlightCancelled = flight?.status === 'Cancelled';
  const delayLabel =
    flight?.status === 'Delayed' && flight?.delay_minutes ? `${flight.delay_minutes}m` : null;

  return (
    <div className="space-y-4">
      {isFlightCancelled && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
        >
          This flight has been cancelled
        </div>
      )}

      <article
        aria-label={`E-Ticket for booking ${booking.booking_reference}`}
        className={`boarding-pass-card relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md ${
          isBookingCancelled ? 'grayscale opacity-75' : ''
        }`}
      >
        {isBookingCancelled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center select-none"
          >
            <span className="-rotate-12 rounded-lg border-4 border-rose-600/60 px-6 py-2 text-4xl font-black tracking-widest text-rose-600/50 sm:text-5xl">
              CANCELLED
            </span>
          </div>
        )}

        <div className="flex flex-col md:flex-row">
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-700 px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
                    />
                  </svg>
                </span>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-brand-100">
                    AirBooking E-Ticket
                  </p>
                  <p className="text-base font-bold">
                    {flight.airline} · <span className="font-mono">{flight.flight_number}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={flight.status} extra={delayLabel} />
                <StatusBadge status={booking.payment_status} />
              </div>
            </div>

            <div className="space-y-6 p-6">
              <div className="grid grid-cols-3 items-center gap-3">
                <div>
                  <p className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                    {flight.origin_airport}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-slate-600">{flight.origin_city}</p>
                </div>

                <div className="flex flex-col items-center text-center">
                  <span className="text-xs font-semibold text-slate-500">
                    {formatDuration(flight.departure_time, flight.arrival_time)}
                  </span>
                  <div className="my-1.5 flex w-full items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-brand-600" />
                    <span className="h-px flex-1 bg-slate-300" />
                    <svg
                      aria-hidden="true"
                      className="h-4 w-4 text-brand-600"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                    </svg>
                    <span className="h-px flex-1 bg-slate-300" />
                    <span className="h-2 w-2 rounded-full bg-brand-600" />
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Direct
                  </span>
                </div>

                <div className="text-right">
                  <p className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                    {flight.destination_airport}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-slate-600">{flight.destination_city}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-100 bg-slate-50/80 p-4 sm:grid-cols-2 print:bg-white">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Departure
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatDateTime(flight.departure_time, { includeWeekday: true })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Arrival
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatDateTime(flight.arrival_time, { includeWeekday: true })}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Passenger
                  </dt>
                  <dd className="mt-0.5 truncate font-semibold text-slate-900">{passengerName}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Booking Ref
                  </dt>
                  <dd className="mt-0.5 font-mono text-base font-bold text-brand-700">
                    {booking.booking_reference}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Seats Booked
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{booking.seats_booked}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Paid
                  </dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {formatCurrency(booking.total_price)}
                  </dd>
                </div>
              </dl>

              <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                Please arrive 2 hours before departure. Carry a valid photo ID.
              </p>
            </div>
          </div>

          <QrStub
            bookingReference={booking.booking_reference}
            paymentStatus={booking.payment_status}
            isCancelledBooking={isBookingCancelled}
          />
        </div>
      </article>
    </div>
  );
}
