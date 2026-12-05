import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The built site goes straight into ../public, which the Worker serves as static assets.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: '../public', emptyOutDir: true, target: 'es2022' },
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
