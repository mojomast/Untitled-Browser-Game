import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages (served from /<repo>/) and itch.io alike.
  base: './',
  server: { open: true },
});
