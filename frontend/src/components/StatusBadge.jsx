const STATUS_STYLES = {
  'On-time': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Delayed: 'bg-amber-50 text-amber-700 border-amber-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
  Boarding: 'bg-sky-50 text-sky-700 border-sky-200',
  Departed: 'bg-sky-50 text-sky-700 border-sky-200',
  Arrived: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function StatusBadge({ status, extra }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      <span>{status}</span>
      {extra ? <span className="opacity-80">({extra})</span> : null}
    </span>
  );
}
