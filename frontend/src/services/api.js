import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_BASE_URL;
export const API_BASE_URL = (configuredApiUrl || (import.meta.env.DEV ? 'http://localhost:5000/api' : '')).replace(/\/+$/, '');
if (!API_BASE_URL) throw new Error('VITE_API_BASE_URL must point to the deployed backend API in production.');

const api = axios.create({
  baseURL: API_BASE_URL,
  // A timeout ends a hung request; booking retries remain safe through the same idempotency key.
  timeout: 20000
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('sc_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
