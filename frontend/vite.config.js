import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (mode === 'production') {
    if (!env.VITE_API_BASE_URL) {
      throw new Error('Set VITE_API_BASE_URL to the deployed backend API URL before building for production.');
    }
    let apiUrl;
    try { apiUrl = new URL(env.VITE_API_BASE_URL); } catch {
      throw new Error('VITE_API_BASE_URL must be an absolute HTTPS URL in production.');
    }
    if (apiUrl.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(apiUrl.hostname)) {
      throw new Error('VITE_API_BASE_URL must use the deployed HTTPS backend address, not localhost.');
    }
    if (apiUrl.pathname.replace(/\/+$/, '').toLowerCase().endsWith('/api/api')) {
      throw new Error('VITE_API_BASE_URL must contain /api only once.');
    }
  }
  return { plugins: [react()], server: { port: 5173 } };
});
