import apiClient from './client';

export async function getAdminStats() {
  const { data } = await apiClient.get('/api/admin/stats/');
  return data;
}

export async function getPendingUsers(params = {}) {
  const { data } = await apiClient.get('/api/admin/users/pending/', { params });
  return data;
}

export async function getAllUsers(params = {}) {
  const clean = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined) clean[k] = v;
  });
  const { data } = await apiClient.get('/api/admin/users/', { params: clean });
  return data;
}

export async function approveUser(userId) {
  const { data } = await apiClient.post(`/api/admin/users/${userId}/approve/`);
  return data;
}

export async function rejectUser(userId, reason = '') {
  const { data } = await apiClient.post(`/api/admin/users/${userId}/reject/`, { reason });
  return data;
}

export async function getAdminFlights(params = {}) {
  const clean = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== '' && v !== null && v !== undefined) clean[k] = v;
  });
  const { data } = await apiClient.get('/api/admin/flights/', { params: clean });
  return data;
}

export async function createAdminFlight(payload) {
  const { data } = await apiClient.post('/api/admin/flights/', payload);
  return data;
}

export async function updateAdminFlight(flightId, payload) {
  const { data } = await apiClient.patch(`/api/admin/flights/${flightId}/`, payload);
  return data;
}

export async function deleteAdminFlight(flightId) {
  await apiClient.delete(`/api/admin/flights/${flightId}/`);
}

export async function updateAdminFlightStatus(flightId, payload) {
  const { data } = await apiClient.put(`/api/admin/flights/${flightId}/status/`, payload);
  return data;
}
