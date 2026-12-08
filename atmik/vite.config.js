import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/apps': 'http://127.0.0.1:8001',
      '/run': 'http://127.0.0.1:8001',
      '/run_sse': 'http://127.0.0.1:8001',
      '/list-apps': 'http://127.0.0.1:8001',
    },
  },
});
