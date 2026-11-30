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

## Current status (2026-11-30)

This branch (`pilot/pixel-knight`) is **Pilot E, a proposal**, not a replacement for the Phase 0 plan on `main`. Read [docs/pilots/pixel-knight.md](docs/pilots/pixel-knight.md). Nothing in SPEC.md is locked by this pilot except the changelog row that points at it.

Done on this branch:
- three.js bumped to exactly 0.187.0 (`@types/three` to match). `package-lock.json` is committed. `npm run build` passes.
- Playable slice: one dungeon, melee, two beetles, a push-crate gate, a locked door with a key, an armored-beetle mini-boss, death and restart. TSL billboard sprites that cast shadows, plus a pixelation + CRT grade with a toggle.
- Sprites are from Kyle's assetrizz `pixel_32` pack, copied under `public/px/`. See CREDITS.md.

Still true for the repo:
- **GitHub Pages may not be turned on.** The repo owner must set Settings → Pages → Source to **GitHub Actions**. Until then the deploy job fails; that's expected, not a code bug.
- The greybox starter on `main` is still the baseline. This pilot does not decide the stack or the art style.

## Next up

A person (Kyle, then usr-frank) should play the slice and say whether sprites-in-3D are worth a second pass. Do not grow this branch into Phase 1. If the proposal is rejected, `main` stays on the Phase 0 greybox plan:

1. One character, one room, attack, one enemy, death and restart.
2. Human playtest before any more systems.

The slice is already split into modules under `src/` (`player.ts`, `enemy.ts`, `world.ts`, `billboard.ts`, `post.ts`, and the rest). Keep new work in modules.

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
