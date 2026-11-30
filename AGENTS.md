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
- Starter scene: greybox room, capsule player, angled overhead perspective camera following the player, WASD/arrow movement clamped inside the walls (`src/main.ts`, `src/input.ts`).
- GitHub Pages deploy on push to `main` (`.github/workflows/deploy.yml`) works: first green deploy 2026-11-30. Live at https://usr-frank.github.io/Untitled-Browser-Game/
- The same workflow also builds every remote `pilot/*` branch into `/pilots/<slug>/` (slug is the branch name after `pilot/`) and writes a `/pilots/` index. A pilot that fails to build is skipped with a warning. Refresh is a push to `main`, `workflow_dispatch`, or a cron every 6 hours. The `github-pages` environment still deploys from `main` only.
- Spec moved into the repo; draft phase table added.
- Build verified (2026-11-30): `npm install && npm run build` passes on Node 22, the built page renders the room and the player moves; `package-lock.json` committed. The build job in CI also passes.

Not yet verified:
- Nobody has opened the live URL in a real browser yet (the agent sandbox can't reach github.io).

## Next up: Phase 0 prototype

The goal (from SPEC.md): one character moves around one greybox room under the 2.5D camera, attacks, fights one enemy type, can die, and restarts. Don't build beyond that unless a person asks.

Suggested order:
1. Playtest the live build (link above) to confirm it loads.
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
