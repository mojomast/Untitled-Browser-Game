import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (served from /<repo>/) and itch.io alike.
  base: './',
  // Top-level await renderer.init() needs esnext on three.js r187's WebGPURenderer.
  build: { target: 'esnext' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
