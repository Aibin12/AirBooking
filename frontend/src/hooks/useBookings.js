import { useCallback, useState } from 'react';
import { getBookings } from '../api/bookings';
import { parseApiError } from '../utils/errors';

export function useBookings() {
  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadBookings = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getBookings(params);
      setBookings(data.results || []);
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

  return { bookings, pagination, loading, error, loadBookings };
}
