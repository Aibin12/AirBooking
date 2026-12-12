import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FlightCard } from '../components/FlightCard';
import { CardSkeleton } from '../components/Spinner';
import { useFlights } from '../hooks/useFlights';

export function FlightsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { flights, pagination, loading, error, loadFlights } = useFlights();

  const [filters, setFilters] = useState({
    origin: searchParams.get('origin') || '',
    destination: searchParams.get('destination') || '',
    airport: searchParams.get('airport') || '',
    date: searchParams.get('date') || '',
    min_seats: searchParams.get('min_seats') || '',
    available_only: searchParams.get('available_only') === 'true',
    ordering: searchParams.get('ordering') || 'departure_time',
    page: Number(searchParams.get('page') || 1),
  });

  const fetchWithFilters = useCallback(
    (current) => {
      loadFlights({
        origin: current.origin.trim().toUpperCase(),
        destination: current.destination.trim().toUpperCase(),
        airport: current.airport.trim().toUpperCase(),
        date: current.date,
        min_seats: current.min_seats || undefined,
        available_only: current.available_only ? true : undefined,
        ordering: current.ordering,
        page: current.page,
      });
    },
    [loadFlights]
  );

  useEffect(() => {
    fetchWithFilters(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function syncAndSearch(nextFilters) {
    setFilters(nextFilters);
    const params = new URLSearchParams();
    if (nextFilters.origin) params.set('origin', nextFilters.origin.trim().toUpperCase());
    if (nextFilters.destination) params.set('destination', nextFilters.destination.trim().toUpperCase());
    if (nextFilters.airport) params.set('airport', nextFilters.airport.trim().toUpperCase());
    if (nextFilters.date) params.set('date', nextFilters.date);
    if (nextFilters.min_seats) params.set('min_seats', nextFilters.min_seats);
    if (nextFilters.available_only) params.set('available_only', 'true');
    if (nextFilters.ordering && nextFilters.ordering !== 'departure_time') {
      params.set('ordering', nextFilters.ordering);
    }
    if (nextFilters.page > 1) params.set('page', String(nextFilters.page));
    setSearchParams(params);
    fetchWithFilters(nextFilters);
  }

  function handleSubmit(e) {
    e.preventDefault();
    syncAndSearch({ ...filters, page: 1 });
  }

  function handleReset() {
    const clean = {
      origin: '',
      destination: '',
      airport: '',
      date: '',
      min_seats: '',
      available_only: false,
      ordering: 'departure_time',
      page: 1,
    };
    syncAndSearch(clean);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Search Flights</h1>
        <p className="mt-1 text-sm text-slate-500">Find upcoming departures by route, airport, date, or seat count.</p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="f-origin" className="mb-1 block text-xs font-medium text-slate-600">
              Origin (IATA)
            </label>
            <input
              id="f-origin"
              type="text"
              maxLength={3}
              placeholder="e.g. COK"
              value={filters.origin}
              onChange={(e) => setFilters((p) => ({ ...p, origin: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-dest" className="mb-1 block text-xs font-medium text-slate-600">
              Destination (IATA)
            </label>
            <input
              id="f-dest"
              type="text"
              maxLength={3}
              placeholder="e.g. DXB"
              value={filters.destination}
              onChange={(e) => setFilters((p) => ({ ...p, destination: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-airport" className="mb-1 block text-xs font-medium text-slate-600">
              Any Airport
            </label>
            <input
              id="f-airport"
              type="text"
              maxLength={3}
              placeholder="Origin or dest"
              value={filters.airport}
              onChange={(e) => setFilters((p) => ({ ...p, airport: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-date" className="mb-1 block text-xs font-medium text-slate-600">
              Departure Date
            </label>
            <input
              id="f-date"
              type="date"
              value={filters.date}
              onChange={(e) => setFilters((p) => ({ ...p, date: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-seats" className="mb-1 block text-xs font-medium text-slate-600">
              Min Seats
            </label>
            <input
              id="f-seats"
              type="number"
              min={1}
              max={9}
              placeholder="1"
              value={filters.min_seats}
              onChange={(e) => setFilters((p) => ({ ...p, min_seats: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="f-order" className="mb-1 block text-xs font-medium text-slate-600">
              Sort By
            </label>
            <select
              id="f-order"
              value={filters.ordering}
              onChange={(e) => setFilters((p) => ({ ...p, ordering: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="departure_time">Earliest departure</option>
              <option value="price">Lowest price</option>
              <option value="-price">Highest price</option>
              <option value="-departure_time">Latest departure</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={filters.available_only}
              onChange={(e) => setFilters((p) => ({ ...p, available_only: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Available &amp; bookable flights only</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              Search
            </button>
          </div>
        </div>
      </form>

      {!loading && !error && (
        <p className="text-sm text-slate-500">
          Showing <span className="font-semibold text-slate-900">{flights.length}</span> of{' '}
          <span className="font-semibold text-slate-900">{pagination.count}</span> matching flights
        </p>
      )}

      {loading && <CardSkeleton count={4} />}
      {!loading && error && (
        <ErrorState
          title="Could not load flights"
          message={error.detail}
          onRetry={() => fetchWithFilters(filters)}
        />
      )}
      {!loading && !error && flights.length === 0 && (
        <EmptyState
          title="No matching flights found"
          description="Try clearing a filter or searching another date."
          action={
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Clear all filters
            </button>
          }
        />
      )}

      {!loading && !error && flights.length > 0 && (
        <div className="space-y-4">
          {flights.map((flight) => (
            <FlightCard key={flight.id} flight={flight} />
          ))}
        </div>
      )}

      {(pagination.previous || pagination.next) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!pagination.previous || loading}
            onClick={() => syncAndSearch({ ...filters, page: Math.max(1, filters.page - 1) })}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-sm text-slate-500">Page {filters.page}</span>
          <button
            type="button"
            disabled={!pagination.next || loading}
            onClick={() => syncAndSearch({ ...filters, page: filters.page + 1 })}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
