# Subpath-safe asset URLs

- Status: Accepted for the Pixel Knight Neon pilot (2026-12-01)
- Not a SPEC.md decision

## Context

GitHub Pages serves this pilot at `/Untitled-Browser-Game/pilots/pixel-knight-neon/`, not at the domain root. The same build should also open from `vite preview` and from a relative host. Absolute paths such as `/px/knight_front.png` 404 on Pages.

## Decision

`vite.config.ts` sets `base: './'`. The Pages workflow can override that with `npm run build -- --base /Untitled-Browser-Game/pilots/pixel-knight-neon/`. `pxUrl` in `src/assets.ts` prefixes sprite paths with `import.meta.env.BASE_URL`. `loadImage` and `loadBank` use `pxUrl`. Shipped PNGs live under `public/px/` (the `pixel_32` pack named in `CREDITS.md`). Source files that are not shipped (`.blend` and similar) stay in `assets-src/`.

## Consequences

- A new sprite is a file under `public/px/` plus a `loadImage` call that goes through `pxUrl`. A hardcoded `/px/...` URL will fail on Pages.
- UI that only needs a URL, including `bindHud` in `src/hud.ts`, imports `pxUrl` from the same module that imports `three/webgpu`. That coupling is listed in the architecture doc. Do not "fix" it by inlining an absolute path.
- Procedural audio in `src/audio.ts` has no files to prefix. Music for an area is a `Theme` in `src/sound/score.ts`.
