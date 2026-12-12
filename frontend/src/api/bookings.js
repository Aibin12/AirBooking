import apiClient from './client';

export async function createBooking(payload) {
  const { data } = await apiClient.post('/api/bookings/', payload);
  return data;
}

export async function getBookings(params = {}) {
  const { data } = await apiClient.get('/api/bookings/', { params });
  return data;
}

export async function getBookingDetail(bookingId) {
  const { data } = await apiClient.get(`/api/bookings/${bookingId}/`);
  return data;
}
