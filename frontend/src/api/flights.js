import apiClient from './client';

export async function searchFlights(params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      cleanParams[key] = value;
    }
  });
  const { data } = await apiClient.get('/api/flights/search/', { params: cleanParams });
  return data;
}

export async function getFlightDetail(flightId) {
  const { data } = await apiClient.get(`/api/flights/${flightId}/`);
  return data;
}

export async function getFlightLiveStatus(flightId) {
  const { data } = await apiClient.get(`/api/flights/${flightId}/live-status/`);
  return data;
}
