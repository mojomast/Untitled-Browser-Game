import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (served from /<repo>/) and itch.io alike.
  base: './',
  // Top-level await is not required, but r187 TSL bundles want a modern target.
  build: { target: 'esnext' },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
});
