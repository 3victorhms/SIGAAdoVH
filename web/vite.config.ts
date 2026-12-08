/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Em desenvolvimento, /api vai para o servidor Node (porta 3001).
    proxy: { '/api': 'http://localhost:3001' }
  },
  test: {
    environment: 'jsdom'
  }
});
