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

This branch is the **Ashen Door** proposal (one crypt, not a locked direction). How to play it, and what it is offering, is in [docs/pilots/ashen-door.md](docs/pilots/ashen-door.md).

Controls (placeholder): WASD or arrows to move, mouse to aim, tap to cut, hold to throw a spark, Space to roll, R to restart.

## Layout

```
index.html          page shell
src/main.ts         boot, loop
src/game.ts         the crypt's rules (placeholder numbers)
src/pipeline.ts     WebGPURenderer, TSL look stack
src/input.ts        keyboard and mouse
public/             static files copied as-is (put glTF/GLB, audio here)
assets-src/         source files (.blend etc.) that are not shipped
```

## Deploy

`main` is the site root: https://usr-frank.github.io/Untitled-Browser-Game/

Remote branches named `pilot/<slug>` are built by that same workflow and published at `/pilots/<slug>/`. The index is https://usr-frank.github.io/Untitled-Browser-Game/pilots/ . This branch's slug is `ashen-door`. The build script ends in `vite build`, and `base` in config is `./`, so the workflow can pass `--base=/<repo>/pilots/<slug>/`. The page does not hard-code root-absolute asset URLs. The dev entry is `./src/main.ts`. A branch that fails `npm run build` is skipped. The job also runs on `workflow_dispatch` and every 6 hours.
