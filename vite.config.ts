import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (served from /<repo>/) and itch.io alike.
  base: './',
  // Top-level await is not required (startup is an async function), but r187's
  // WebGPU + TSL examples are authored for an esnext bundle target.
  build: { target: 'esnext' },
  server: { open: true },
});
