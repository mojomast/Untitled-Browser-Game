# AGENTS.md

Instructions for any AI agent (Claude, Codex, Copilot, Cursor, etc.) working in this repo. Read this first, then [SPEC.md](SPEC.md).

This branch is the Pixel Knight Neon app. Humans and agents changing it should start at [docs/pixel-knight/README.md](docs/pixel-knight/README.md): architecture and file map, task cookbook, contributing, glossary, and the ADRs. The pilot notes in [docs/pilots/pixel-knight-neon.md](docs/pilots/pixel-knight-neon.md) are the design proposal. They do not lock [SPEC.md](SPEC.md).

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

This branch (`pilot/pixel-knight-neon`) is **Pilot E2 (Gemini Neon pass), a proposal** branched from `pilot/pixel-knight`, not a replacement for the Phase 0 plan on `main`. Read [docs/pilots/pixel-knight-neon.md](docs/pilots/pixel-knight-neon.md). Nothing in SPEC.md is locked by this pilot except the changelog row that points at it.

Done on this branch:
- Grok pass on top of the Gemini Neon slice (see [docs/pilots/RESEARCH-grok-pass.md](docs/pilots/RESEARCH-grok-pass.md)): Crypt Shade and Lantern Moth, Moonwell boon/curse room, Ash Warden when the Glass Vow is taken, Swarm Pact second waves, a Riposte meter (Q), three challenge modifiers, letter-graded results, and a pause/settings/touch HUD (volume, reduced motion, large HUD, replayable hints). Still a proposal.
- three.js 0.187.0 (`three/webgpu` + `three/tsl` + `RenderPipeline`) with automatic WebGL2 fallback and subpath-safe builds (`npm run build -- --base /Untitled-Browser-Game/pilots/pixel-knight-neon/`).
- Cutting-edge HD-2D graphics: derived tangent-space normal maps on lit shadow-casting billboard sprites, flickering shadow-casting torches, volumetric TSL god-ray shafts, procedural TSL water & lava, GPU compute ambient particles (`renderer.compute()`) with WebGL2 instanced fallback, HDR bloom, hero-tracked tilt-shift DoF, procedural 3D LUT color grading, optional MRT half-res GTAO (`Ultra`), and 4 picture styles + 4 quality presets.
- Roguelite gameplay depth: seeded runs with Daily Seed and four Oaths. A started run walks a fixed 11-room region (ability gates, shortcuts, shrines, a seen/visited map) so the seed cannot softlock; the title screen still shows the courtyard. Room kinds still include courtyard, flooded cloister, magma forge, push-crate puzzle vault, sanctuary campfire, Moonwell, elite gauntlet, and boss sanctum. Foes include the original archetypes plus Bulwark, Lancer, Chanter, and the Chain Seneschal. 2 swappable weapon stances (Knight Broadsword & Storm Halberd) + Runic Javelin alt, light/heavy strings with finishers, a poise break, Riposte, Phase Step, Rook Climb, Grappling Hook, 12 verb-socket synergy relics, `localStorage` Sanctuary meta (including health and stamina shards), combo/score, end-of-run recap, standard-gamepad play through the menus, and accessibility options (Assist Mode, Soft Shake, High-Contrast Telegraphs, Mute, dead zone, rumble).
- Expanded MIT `pixel_32` sprites/icons from `mojomast/assetrizz` under `public/px/` (see CREDITS.md).
- Gale wing (proposal, `cloud/pk-content`): Gale Aerie, Windrelight Loft, and Saltglass Cache behind the Hook. New foes are the Rime Cantor, Aegis Charger, Gale Swooper, Salt Burrower, Glass Splitter, and the two-phase Gale Harrier. Gale Dash and the Heart Locket are meta-save pickups.

Still true for the repo:
- **GitHub Pages may not be turned on.** The repo owner must set Settings → Pages → Source to **GitHub Actions**. Until then the deploy job fails; that's expected, not a code bug.
- The greybox starter on `main` is still the baseline. This pilot does not decide the stack or the art style.

## Next up

A person (Kyle, then usr-frank) should play Pilot E2 on a desktop WebGPU browser with a standard gamepad (to exercise native compute particles, `Ultra` GTAO, haptics, the 11-room region, and the Gale wing) and decide whether HD-2D sprites-in-3D, the oaths, and the ability map are worth carrying into Phase 1. Phase Step opens the wing from the Sunken Cache; the Hook opens Saltglass Cache. Do not grow this branch into Phase 1 until reviewed. The HUD still needs a physical pad and a phone-sized playtest. If the proposal is rejected, `main` stays on the Phase 0 greybox plan:

1. One character, one room, attack, one enemy, death and restart.
2. Human playtest before any more systems.

The slice is already split into modules under `src/` (`game.ts`, `rooms.ts`, `player.ts`, `enemy.ts`, `billboard.ts`, `post.ts`, and the rest). Keep new work in modules. The codemap is [docs/pixel-knight/ARCHITECTURE.md](docs/pixel-knight/ARCHITECTURE.md). Every file in `src/` belongs to a layer (core, content, ports, render, platform, ui, mixed, app). Rules and content must stay free of three.js and browser APIs, and `scripts/check-boundaries.mjs` enforces that in `npm test`. Read [docs/pixel-knight/MODULARITY.md](docs/pixel-knight/MODULARITY.md) before adding a file.

## Commands

```sh
npm install
npm run dev        # Vite dev server
npm run build      # tsc --noEmit && vite build into dist/
npm run build -- --base /Untitled-Browser-Game/pilots/pixel-knight-neon/
npm run preview    # serve dist/ locally
npm run typecheck  # tsc --noEmit
npm test           # node --experimental-strip-types --test tests/*.test.mjs
node --experimental-strip-types --test tests/pk-quest.test.mjs   # one file
node docs/pixel-knight/check-links.mjs   # docs path check
npm run check:boundaries                 # layer rules (also part of npm test)
```

Requires Node 20+. `tsconfig.json` has `"strict": true`, `noUnusedLocals`, and `noUnusedParameters`. Do not weaken those flags to make a change compile.

Pages for this pilot: `/Untitled-Browser-Game/pilots/pixel-knight-neon/`. Asset URLs go through `pxUrl` in `src/assets.ts` (`import.meta.env.BASE_URL`). Vite `base` defaults to `./` in `vite.config.ts`.

## Rules

- **Strict TypeScript.** `npm run build` runs `tsc --noEmit` before Vite. Fix the type. Do not cast through `any` or turn a flag off.
- **Never weaken a test.** Suites live in `tests/*.test.mjs` and import `src/*.ts` with Node's type stripper. Add a `test()` when you add content. Do not delete an assertion, skip a case, or loosen an expected value so a red check goes green. `tests/pk-bestiary.test.mjs` locks the original foe HP numbers. `tests/pk-region.test.mjs` requires `auditReachability()` to return `[]` and exactly one area with `boss: true`.
- **No secrets.** Do not commit tokens, keys, `.env` files, or private hostnames. `.github/workflows/deploy.yml` does not run a secret scanner. Run gitleaks (or read the diff yourself if it is not installed) before you push.
- **Never force-push.**
- **Do not decide the game.** This branch is a proposal. Placeholder numbers stay marked as placeholders. Disagreements go in [SPEC.md](SPEC.md) Open questions. Log a docs or design pass in the spec Changelog.

## Where things live

| Path | What it is |
|---|---|
| `src/main.ts` | Boots `bindHud` and `createGame` |
| `src/game.ts` | Loop, saves, combat wiring, room changes |
| `src/region.ts` | Area graph (`AREAS`) |
| `src/rooms.ts` | Mesh build and foe spawn |
| `src/player.ts`, `src/enemy.ts` | Knight and foes |
| `src/quest.ts`, `src/sidequests.ts`, `src/shop.ts`, `src/setpieces.ts` | Quest, side quests, shop, arenas |
| `tests/` | `node:test` suites (`pk-*.test.mjs`) |
| `public/px/` | Shipped `pixel_32` PNGs |
| `index.html` | Always-on HUD shell |
| `docs/pixel-knight/` | Contributor docs for this pilot |

Task recipes (which function to edit, and which test to add) are in [docs/pixel-knight/HOWTO.md](docs/pixel-knight/HOWTO.md). Setup and PR shape are in [docs/pixel-knight/CONTRIBUTING.md](docs/pixel-knight/CONTRIBUTING.md).

## Repo conventions

- Shipped assets (glTF/GLB, audio) go in `public/`; source files (.blend etc.) in `assets-src/`.
- Commit messages: short imperative summary; prefix spec-only changes with `spec:`.
- Small, working commits to `main` are fine. Anything that changes the design, the stack or another person's area goes in a pull request so the owner can review.
- Make sure `npm run build` passes before pushing. Never commit `node_modules/`, `dist/` or `.claude/settings.local.json`.
- Update the "Current status" and "Next up" sections of this file when you finish a chunk of work, so the next agent can pick up where you left off.
