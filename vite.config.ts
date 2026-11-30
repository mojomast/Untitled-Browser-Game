import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (served from /<repo>/) and itch.io alike.
  base: './',
  // Top-level await and TSL/WebGPU output need a modern target. See docs/pilots/little-fox-diorama.md.
  build: { target: 'esnext' },
  server: { open: true },
});
