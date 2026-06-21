import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy all API calls to the backend so CORS is never an issue in dev.
    // Set VITE_API_URL in .env.local to override in production builds.
    proxy: {
      '/internal': { target: 'http://localhost:3000', changeOrigin: true },
      '/v1': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  resolve: {
    alias: { '@': '/src' },
  },
});
