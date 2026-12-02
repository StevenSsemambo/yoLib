import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  // YOLIB_SINGLE=1 builds one self-contained script (used for the single-file preview page)
  build: process.env.YOLIB_SINGLE ? { outDir: 'dist-single', modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } } : {},
  test: { environment: 'jsdom', globals: true, include: ["tests/**/*.test.{js,jsx}"], setupFiles: ["tests/setup.js"] },
});
