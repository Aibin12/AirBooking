import axios from 'axios';

const ACCESS_KEY = 'airbooking_access';
const REFRESH_KEY = 'airbooking_refresh';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens({ access, refresh }) {
  if (access) localStorage.setItem(ACCESS_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let onAuthFailure = null;
export function setAuthFailureHandler(handler) {
  onAuthFailure = handler;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, newAccessToken = null) {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(newAccessToken);
    }
  });
  failedQueue = [];
}

const AUTH_BYPASS_PATHS = ['/api/auth/login/', '/api/auth/register/', '/api/auth/token/refresh/'];

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.code;
    const requestUrl = originalRequest?.url || '';

    const isAuthEndpoint = AUTH_BYPASS_PATHS.some((p) => requestUrl.includes(p));

    // If user was rejected/unapproved after login, immediately sign out instead of refreshing
    if (status === 401 && (errorCode === 'account_rejected' || errorCode === 'account_pending')) {
      clearTokens();
      if (onAuthFailure) onAuthFailure(errorCode);
      return Promise.reject(error);
    }

    if (status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      const refresh = getRefreshToken();
      if (!refresh) {
        clearTokens();
        if (onAuthFailure) onAuthFailure();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshResponse = await axios.post(
          `${API_BASE_URL}/api/auth/token/refresh/`,
          { refresh },
          { headers: { 'Content-Type': 'application/json' }, timeout: 10000 }
        );
        const newAccess = refreshResponse.data.access;
        const newRefresh = refreshResponse.data.refresh;
        setTokens({ access: newAccess, refresh: newRefresh });
        processQueue(null, newAccess);
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearTokens();
        if (onAuthFailure) onAuthFailure(refreshError?.response?.data?.code);
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function getApiDocsUrl() {
  return `${API_BASE_URL}/api/docs/`;
}

export default apiClient;
