import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['REACT_APP_', 'PORT', 'HOST']);
  const api = process.env.REACT_APP_API_URL ?? env.REACT_APP_API_URL ?? 'http://127.0.0.1:3000';
  if (api) {
    const url = new URL(api);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('REACT_APP_API_URL must be an HTTP(S) URL without credentials, query, or fragment.');
    }
  }
  return {
    plugins: [react()],
    base: '/CorporateSocialNetwork/',
    envPrefix: '__GROUPOMANIA_PUBLIC_',
    define: { 'process.env.REACT_APP_API_URL': JSON.stringify(api) },
    server: { host: process.env.HOST ?? env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? env.PORT ?? 3001), strictPort: true },
    build: { outDir: 'build' }
  };
});