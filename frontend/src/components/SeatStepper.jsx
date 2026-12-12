import { formatCurrency } from '../utils/formatters';

export function SeatStepper({ value, onChange, availableSeats, unitPrice, disabled = false }) {
  const maxSeats = Math.max(0, Math.min(availableSeats, 9));

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">Passengers / Seats</p>
          <p className="text-xs text-slate-500">Max {maxSeats} seats (up to 9 per booking)</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={disabled || value <= 1}
            onClick={() => onChange(Math.max(1, value - 1))}
            aria-label="Decrease seats"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            −
          </button>
          <span className="w-6 text-center text-base font-bold text-slate-900" aria-live="polite">
            {value}
          </span>
          <button
            type="button"
            disabled={disabled || value >= maxSeats}
            onClick={() => onChange(Math.min(maxSeats, value + 1))}
            aria-label="Increase seats"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 pt-3">
        <span className="text-sm text-slate-600">
          {value} × {formatCurrency(unitPrice)}
        </span>
        <span className="text-lg font-bold text-slate-900">
          Total: {formatCurrency(Number(unitPrice) * value)}
        </span>
      </div>
    </div>
  );
}
