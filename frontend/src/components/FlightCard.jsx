import { Link } from 'react-router-dom';
import { formatCurrency, formatDateShort, formatDuration, formatTime } from '../utils/formatters';
import { StatusBadge } from './StatusBadge';

export function FlightCard({ flight }) {
  const isSoldOut = flight.available_seats <= 0;
  const isCancelled = flight.status === 'Cancelled';
  const lowSeats = flight.available_seats > 0 && flight.available_seats <= 5;
  const delayLabel = flight.status === 'Delayed' && flight.delay_minutes ? `${flight.delay_minutes}m` : null;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-500/40 hover:shadow-md">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-900">{flight.airline}</span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
              {flight.flight_number}
            </span>
            <StatusBadge status={flight.status} extra={delayLabel} />
            {lowSeats && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                Only {flight.available_seats} left
              </span>
            )}
            {isSoldOut && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                Sold out
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 items-center gap-2 sm:max-w-md">
            <div>
              <p className="text-lg font-bold text-slate-900">{formatTime(flight.departure_time)}</p>
              <p className="text-sm font-semibold text-slate-700">{flight.origin_airport}</p>
              <p className="truncate text-xs text-slate-500">{flight.origin_city}</p>
            </div>

            <div className="flex flex-col items-center text-center">
              <span className="text-xs font-medium text-slate-500">
                {formatDuration(flight.departure_time, flight.arrival_time)}
              </span>
              <div className="my-1 flex w-full items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
                <span className="h-px flex-1 bg-slate-300" />
                <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
              </div>
              <span className="text-[11px] text-slate-400">{formatDateShort(flight.departure_time)}</span>
            </div>

            <div className="text-right">
              <p className="text-lg font-bold text-slate-900">{formatTime(flight.arrival_time)}</p>
              <p className="text-sm font-semibold text-slate-700">{flight.destination_airport}</p>
              <p className="truncate text-xs text-slate-500">{flight.destination_city}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <div className="sm:text-right">
            <p className="text-2xl font-bold text-slate-900">{formatCurrency(flight.price)}</p>
            <p className="text-xs text-slate-500">
              {flight.available_seats} / {flight.total_seats} seats available
            </p>
          </div>
          <Link
            to={`/flights/${flight.id}`}
            className={`mt-0 inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 sm:mt-3 ${
              isSoldOut || isCancelled
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-brand-600 text-white hover:bg-brand-700'
            }`}
          >
            {isSoldOut || isCancelled ? 'View details' : 'Select flight'}
          </Link>
        </div>
      </div>
    </article>
  );
}
