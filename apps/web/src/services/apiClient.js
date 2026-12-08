import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 300000, 
  headers: {
    'Content-Type': 'application/json'
  }
});

// In-memory token — set by AuthContext
let currentAccessToken = null;
let onUnauthorized = null;
let isRefreshing = false;
let refreshPromise = null;

export function setAccessToken(token) {
  currentAccessToken = token;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Request interceptor: attach access token
apiClient.interceptors.request.use((config) => {
  if (currentAccessToken) {
    config.headers.Authorization = `Bearer ${currentAccessToken}`;
  }
  return config;
});

// Response interceptor: normalize errors + auto-refresh on 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Network error
    if (!error.response) {
      return Promise.reject({
        code: 'NETWORK_ERROR',
        message: 'Cannot reach server. Check your internet connection.',
        status: 0
      });
    }

    const { status } = error.response;

    // Auto-refresh on 401 (but not for auth endpoints themselves)
    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh') ||
      originalRequest?.url?.includes('/auth/logout') ||
      originalRequest?.url?.includes('/auth/signup');

    if (status === 401 && !isAuthEndpoint && !originalRequest._retry) {
      originalRequest._retry = true;

      // If already refreshing, wait for it
      if (isRefreshing) {
        try {
          await refreshPromise;
          originalRequest.headers.Authorization = `Bearer ${currentAccessToken}`;
          return apiClient(originalRequest);
        } catch {
          return Promise.reject(normalizeError(error));
        }
      }

      isRefreshing = true;
      refreshPromise = apiClient
        .post('/auth/refresh')
        .then((res) => {
          const newToken = res.data?.data?.accessToken;
          if (newToken) {
            currentAccessToken = newToken;
          }
          return newToken;
        })
        .catch((refreshErr) => {
          currentAccessToken = null;
          if (onUnauthorized) onUnauthorized();
          throw refreshErr;
        })
        .finally(() => {
          isRefreshing = false;
          refreshPromise = null;
        });

      try {
        await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${currentAccessToken}`;
        return apiClient(originalRequest);
      } catch {
        return Promise.reject(normalizeError(error));
      }
    }

    return Promise.reject(normalizeError(error));
  }
);

function normalizeError(error) {
  const { data, status } = error.response;
  const apiError = data?.error || {};
  return {
    code: apiError.code || 'UNKNOWN_ERROR',
    message: apiError.message || 'Something went wrong',
    details: apiError.details || null,
    status
  };
}

export default apiClient;