import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy API calls to backend during dev
    proxy: {
      '/rtpCapabilities': 'http://localhost:3000',
      '/createTransport': 'http://localhost:3000',
      '/connectTransport': 'http://localhost:3000',
      '/consume': 'http://localhost:3000',
      '/auth': 'http://localhost:3000',
      '/state': 'http://localhost:3000',
      '/analytics': 'http://localhost:3000',
      '/stcp': 'http://localhost:3000',
    },
  },
});
