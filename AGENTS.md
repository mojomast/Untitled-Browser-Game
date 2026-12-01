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

The slice is already split into modules under `src/` (`player.ts`, `enemy.ts`, `world.ts`, `billboard.ts`, `post.ts`, and the rest). Keep new work in modules.

## Commands

```sh
npm install
npm run dev        # dev server
npm run build      # tsc --noEmit + vite build into dist/
npm run typecheck
npm test           # node:test suites under tests/
```

Requires Node 20+.

## Repo conventions

- Shipped assets (glTF/GLB, audio) go in `public/`; source files (.blend etc.) in `assets-src/`.
- Commit messages: short imperative summary; prefix spec-only changes with `spec:`.
- Small, working commits to `main` are fine. Anything that changes the design, the stack or another person's area goes in a pull request so the owner can review.
- Make sure `npm run build` passes before pushing. Never commit `node_modules/`, `dist/` or `.claude/settings.local.json`.
- Update the "Current status" and "Next up" sections of this file when you finish a chunk of work, so the next agent can pick up where you left off.
