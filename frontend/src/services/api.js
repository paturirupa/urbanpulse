import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  // Include credentials if backend sets cookies (safe for dev); not required for Bearer tokens
  withCredentials: true,
});

// A small helper to read the preferred token keys while keeping backward compatibility
const getStoredAccessToken = () => {
  return localStorage.getItem('accessToken') || localStorage.getItem('token') || null;
};

// Request interceptor: attach access token if present
api.interceptors.request.use(
  (config) => {
    const token = getStoredAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// If a token already exists (page reload), set a default header so tools that use api.defaults will have it
const existing = getStoredAccessToken();
if (existing) {
  api.defaults.headers.common['Authorization'] = `Bearer ${existing}`;
}

// Helper to explicitly set or remove the default Authorization header (use after login/logout)
export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('accessToken', token);
    localStorage.setItem('token', token);
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('token');
    delete api.defaults.headers.common['Authorization'];
  }
}

// Refresh token flow with queueing while a refresh is in progress
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

// Response interceptor: try to refresh on 401 and retry original requests
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest?._retry) {
      const refreshToken = localStorage.getItem('refreshToken');

      // If no refresh token available -> force logout
      if (!refreshToken) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('token');
        window.location.href = '/login';
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // queue the request until refresh finishes
        return new Promise(function (resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = 'Bearer ' + token;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshUrl = `${api.defaults.baseURL.replace(/\/$/, '')}/auth/refresh-token`;

      return new Promise((resolve, reject) => {
        // Use plain axios to avoid interceptors on the refresh call
        axios
          .post(refreshUrl, { refreshToken })
          .then((res) => {
            const data = res.data || {};
            // expected response shape: { accessToken, refreshToken? }
            const newAccess = data.accessToken || data.token || null;
            const newRefresh = data.refreshToken || refreshToken;

            if (!newAccess) {
              throw new Error('No access token in refresh response');
            }

            // store tokens (keep legacy `token` key for compatibility)
            localStorage.setItem('accessToken', newAccess);
            localStorage.setItem('token', newAccess);
            if (newRefresh) localStorage.setItem('refreshToken', newRefresh);

            api.defaults.headers.common['Authorization'] = 'Bearer ' + newAccess;
            originalRequest.headers['Authorization'] = 'Bearer ' + newAccess;
            processQueue(null, newAccess);
            resolve(api(originalRequest));
          })
          .catch((err) => {
            processQueue(err, null);
            // cleanup and force login
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
            localStorage.removeItem('token');
            window.location.href = '/login';
            reject(err);
          })
          .finally(() => {
            isRefreshing = false;
          });
      });
    }

    return Promise.reject(error);
  }
);

export default api;