# AGENTS.md

Instructions for any AI agent (Claude, Codex, Copilot, Cursor, etc.) working in this repo. Read this first, then [SPEC.md](SPEC.md).

## The project

A top-down, 2.5D action-adventure that runs in the browser. Two-person team, working on GitHub at `usr-frank/Untitled-Browser-Game`.

- **Content lead:** usr-frank (levels, art, enemies, look and sound; helps with code sometimes)
- **Code lead:** not yet named (the second collaborator is expected to take it; see SPEC.md)

Stack: three.js + TypeScript (strict) + Vite, deployed to GitHub Pages. These are starting picks, not **Decided** in the spec.

## Source of truth

- **[SPEC.md](SPEC.md) is the design doc.** Only lines marked **Decided:** are locked. Everything else (camera, art style, physics, co-op) is still open, so keep code easy to swap out.
- The old Claude Doc version of the spec is frozen. Don't edit it.
- Spec rules: add rather than overwrite, tag proposals with initials (agents use `[Claude]`, `[Codex]` etc.), put disagreements in Open questions, and **log every pass in the spec's Changelog** (newest on top, "Who" = `<agent>, for <person>`).
- Don't make design decisions on the team's behalf. If the work needs one, pick the simplest placeholder, say so in code comments, and add an Open question to SPEC.md.

## Current status (2026-12-01)

This branch is **Pilot B2 — Little Fox (Neon)**, a graphics and gameplay proposal branched from `pilot/little-fox-diorama`. It is not a locked direction. The Gemini write-up is [docs/pilots/little-fox-neon.md](docs/pilots/little-fox-neon.md). The 2026-12-01 depth pass notes are in that file's section 5 and in [docs/pilots/RESEARCH-grok-pass.md](docs/pilots/RESEARCH-grok-pass.md).

On this branch:
- three.js is pinned to 0.187.0 (`package-lock.json` included). `WebGPURenderer` with WebGL2 fallback and automatic `onDeviceLost` recovery, TSL painterly toon lighting, GPU-instanced compute-driven interactive grass (`src/render/grass.ts`), TSL caustic water, orthographic volumetric sunbeams & ground mist, compute ambient weather particles (`src/render/particles.ts`), 4 dynamic moods (`src/render/moods.ts`), and a 4-tier quality `RenderPipeline` (MRT selective bloom, denoised GTAO, outline, tilt-shift DOF with live focus pulls, split-tone color grading, FXAA). The depth pass did not add compute kernels or extra MRTs.
- Gameplay across the original four zones plus **Lantern Fen** (south arch): Foxfire Pounce, Reed Lurkers, braziers, dew motes, a bell gate, Relic #4, and a mothkeeper quest. Title-screen run modifiers (Standard, Glass Paw, Dusk Rush, Swarm Tide, Relic Hunt) and their bests live in the same `little-fox-neon-v1` save. UI adds a pause card, how-to, objective line, volume, reduced motion, touch controls, and coach marks.
- Played through in headless Chrome on the WebGL2 fallback (0 console errors): the earlier Neon route (secret wall, pond moods, charm altar, sun-stones, Moss Warden, recap) plus the fen arch, all three braziers, the pounce across the blackwater, the bell, Lantern Heart, three dew motes, and the mothkeeper turn-in. Native hardware WebGPU remains to be smoke-tested outside SwiftShader.
- `npm run build -- --base /Untitled-Browser-Game/pilots/little-fox-neon/` builds cleanly with relative paths for GitHub Pages preview publishing.

Main's greybox is live at https://usr-frank.github.io/Untitled-Browser-Game/. This branch does not merge to `main` automatically; it is open as a draft PR for review.

## Next up

Smoke-test on a real hardware WebGPU browser (desktop Chrome/Edge/Safari) and run a human playtest of combat feel (parry window, Dash-Strike, Foxfire Pounce, Beetle charge, fen bell, Moss Warden Phase-2, Charm/Synergy and modifier balance) before deciding whether to promote any piece into `SPEC.md`.

## Commands

```sh
npm install
npm run dev        # dev server
npm run build      # tsc --noEmit + vite build into dist/
npm run typecheck
```

Requires Node 20+.

## Repo conventions

- Shipped assets (glTF/GLB, audio) go in `public/`; source files (.blend etc.) in `assets-src/`.
- Commit messages: short imperative summary; prefix spec-only changes with `spec:`.
- Small, working commits to `main` are fine. Anything that changes the design, the stack or another person's area goes in a pull request so the owner can review.
- Make sure `npm run build` passes before pushing. Never commit `node_modules/`, `dist/` or `.claude/settings.local.json`.
- Update the "Current status" and "Next up" sections of this file when you finish a chunk of work, so the next agent can pick up where you left off.
