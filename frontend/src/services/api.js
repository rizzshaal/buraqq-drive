import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Automatically attach JWT token to protected API requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('buraqq_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Clear stale session on 401 for non-auth login/register routes
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    const isAuthAttempt =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/reset-password');

    if (error.response?.status === 401 && !isAuthAttempt) {
      localStorage.removeItem('buraqq_token');
      localStorage.removeItem('buraqq_user');
      window.dispatchEvent(new Event('buraqq:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.error || error?.message || fallback;
}

export default api;
