export function StatCard({ label, value, subtext, accent = 'brand' }) {
  const accentClasses = {
    brand: 'border-l-brand-600',
    emerald: 'border-l-emerald-600',
    amber: 'border-l-amber-500',
    slate: 'border-l-slate-700',
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 border-l-4 bg-white p-5 shadow-sm ${
        accentClasses[accent] || accentClasses.brand
      }`}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
    </div>
  );
}
