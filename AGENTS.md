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

This branch is **Pilot C, a proposal**, not a direction the team has picked. The writeup is [docs/pilots/underworld-rush.md](docs/pilots/underworld-rush.md). Nothing in SPEC.md is decided by this branch except the changelog row that points at it.

Done on this branch:
- `npm install` and `npm run build` pass on three.js 0.187.0. `package-lock.json` is committed.
- Playable slice: vestibule braziers, a gate, three waves of compute-driven imps, a boon choice, an Ash Warden mini-boss with ring shockwaves, death and restart. Modules live under `src/`.
- WebGPURenderer with an automatic WebGL2 fallback. The machine that first ran it had no WebGPU adapter, so that run used WebGL2.

Still true from main, and not changed here:
- **GitHub Pages may not be turned on.** Settings → Pages → Source must be **GitHub Actions**. Until then the deploy job fails; that's expected, not a code bug.

## Next up: Phase 0 prototype

On `main`, Phase 0 is still the greybox room below. This branch goes past it only as a proposal. Don't merge it on the team's behalf.

The goal (from SPEC.md): one character moves around one greybox room under the 2.5D camera, attacks, fights one enemy type, can die, and restarts. Don't build beyond that unless a person asks.

Suggested order:
1. Verify the build (above).
2. Player attack: a short melee swing with a hitbox in front of the player (mouse or key; placeholder input, note it in Open questions).
3. One enemy type: chases the player, deals contact damage, has health, dies when hit enough.
4. Player health, death, and restart (a simple HUD line is enough).
5. Tune feel (speed, attack timing, knockback) and stop; the gate to Phase 1 is a human playtest.

As the game grows, split `src/main.ts` into modules (e.g. `player.ts`, `enemy.ts`, `world.ts`) rather than growing one file.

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
