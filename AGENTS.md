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

Done:
- **Proposal, not a locked direction:** branch `pilot/ashen-door` is Pilot A, a Death's Door-style crypt slice. Pitch, controls, the r187 look stack, and the open questions it speaks to are in [docs/pilots/ashen-door.md](docs/pilots/ashen-door.md).
- The slice has a start, a shield knight, three braziers and a grate, a crow-reaper, a death card, and a restart. Modules live under `src/`. Feel numbers are placeholders. `three` is pinned to 0.187.0.
- GitHub Pages on `main` is live at https://usr-frank.github.io/Untitled-Browser-Game/ . The same workflow builds every remote `pilot/*` branch into `/pilots/<slug>/` (slug is the branch name after `pilot/`) and writes a `/pilots/` index. A pilot that fails to build is skipped. Refresh is a push to `main`, `workflow_dispatch`, or a cron every 6 hours. This branch is meant to land at `/pilots/ashen-door/`. `npm run build` ends in `vite build`, so that job's `--base` is honored.

Still true:
- The crypt look, the crow, and the combat numbers are one offer. SPEC.md open questions stay open.

## Next up

A person should play the proposal (keyboard and mouse, a few minutes) and say whether the mood is worth keeping. The gate to Phase 1 is still that human playtest, not this branch.

Don't treat Ashen Door as the game. Other pilots are on their own branches. If this one is rejected, the useful leftover is the r187 renderer boot in `src/pipeline.ts`, which is written so it can be swapped.

As the game grows, keep splitting modules rather than growing `src/game.ts`.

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
