import { useCallback, useState } from 'react';
import { searchFlights } from '../api/flights';
import { parseApiError } from '../utils/errors';

export function useFlights() {
  const [flights, setFlights] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadFlights = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);
    try {
      const data = await searchFlights(params);
      setFlights(data.results || []);
      setPagination({
        count: data.count ?? 0,
        next: data.next ?? null,
        previous: data.previous ?? null,
      });
      return data;
    } catch (err) {
      const parsed = parseApiError(err);
      setError(parsed);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { flights, pagination, loading, error, loadFlights };
}
