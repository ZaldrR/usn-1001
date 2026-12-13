import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/static/usn-demo/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../registration/static/usn-demo', emptyOutDir: true },
});
