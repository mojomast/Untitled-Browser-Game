# Untitled Browser Game

A top-down, 2.5D action-adventure that runs in the browser. Built with three.js, TypeScript and Vite.

Design lives in the living spec: **[SPEC.md](SPEC.md)**. Edit it right here in the repo; it's the source of truth for what we're building.

AI agents (and humans catching up): current status and next steps are in [AGENTS.md](AGENTS.md).

## Getting started

Requires Node.js 20 or newer.

```sh
npm install
npm run dev       # dev server with hot reload
npm run build     # typecheck + production build into dist/
npm run preview   # serve the production build locally
```

Controls on this branch are the Glass Tide proposal. See [docs/pilots/glass-tide.md](docs/pilots/glass-tide.md). That write-up is a proposal for usr-frank, not a locked direction.

## Layout

```
index.html          page shell
src/main.ts         renderer, scene, camera, game loop
src/input.ts        keyboard input
public/             static files copied as-is (put glTF/GLB, audio here)
assets-src/         source files (.blend etc.) that are not shipped
```

## Deploy

Pushing to `main` builds and deploys to GitHub Pages through `.github/workflows/deploy.yml`.
One-time setup: in the GitHub repo, go to Settings → Pages → Source and pick **GitHub Actions**.
