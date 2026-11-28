import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  test: { environment: 'jsdom', globals: true, include: ["tests/**/*.test.{js,jsx}"], setupFiles: ["tests/setup.js"] },
});
