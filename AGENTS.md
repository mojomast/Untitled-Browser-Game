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

This branch is **Pilot B2 — Little Fox (Neon)**, a graphics and gameplay proposal branched from `pilot/little-fox-diorama`. It is not a locked direction. The Gemini write-up is [docs/pilots/little-fox-neon.md](docs/pilots/little-fox-neon.md). Depth notes are section 5; the controller and metroidvania pass is section 6; the combat pass is section 7. Research is [docs/pilots/RESEARCH-grok-pass.md](docs/pilots/RESEARCH-grok-pass.md).

On this branch:
- three.js is pinned to 0.187.0 (`package-lock.json` included). `WebGPURenderer` with WebGL2 fallback and automatic `onDeviceLost` recovery, TSL painterly toon lighting, GPU-instanced compute-driven interactive grass (`src/render/grass.ts`), TSL caustic water, orthographic volumetric sunbeams & ground mist, compute ambient weather particles (`src/render/particles.ts`), 4 dynamic moods (`src/render/moods.ts`), and a 4-tier quality `RenderPipeline` (MRT selective bloom, denoised GTAO, outline, tilt-shift DOF with live focus pulls, split-tone color grading, FXAA). Later passes did not add compute kernels or extra MRTs. Areas tint the existing hemisphere, sun, and fog. Foxfire Sight is a point light on the fox.
- Gameplay: the original zones, Lantern Fen, plus Rootway, Gale Span, and Gloam Pocket. Abilities in order are Foxfire Pounce, Burrow, Foxfire Sight, and Glide. Shrines heal and become map warps. A minimap and a full map record explored cells. New creatures are the Lantern Moth, Soil Snapper, Gale Wisp, and the ability-gated Gloam Keeper. The same `little-fox-neon-v1` save merges the new fields (abilities, map, shrines, shortcuts, deadzone, rumble, pad layout).
- A standard gamepad can play the run and the menus (title, pause, settings, how-to, map, recap, charms). Prompts follow the last device. Garden and Shield layouts, a deadzone slider, and a rumble toggle are saved. Garden is RT/A light, RB heavy, B dodge, LB block, Y sight. Shield swaps only block and sight. Right-stick aim stays `stickAimY = right.y` (screen-up aims north).
- Combat: light and heavy (plus a charged heavy), routes LLL / LLH / HH / HL, a 145 ms buffer, and dodge/burrow/pounce cancels. The combo pill shows the score multiplier and the route. Finishers and poise breaks add score on top of combo, charm, and modifier multipliers. Enemies and the Gloam Keeper have a poise bar; a break is a punish window with hit-stop, flash, knockback, and rumble. Sight marks a weak point, a glide can land a strike, and a burrow can end in an uppercut.
- Headless Chrome on the WebGL2 fallback is the verification path (`window.__FOX_PILOT__.setSimPad`). Native hardware WebGPU and a physical gamepad remain to be smoke-tested outside SwiftShader.
- `npm run build -- --base /Untitled-Browser-Game/pilots/little-fox-neon/` builds cleanly with relative paths for GitHub Pages preview publishing.
- Content proposal on `cloud/lf-content` (not a locked direction): Bellmeadow (pounce, south of the fen), Saltglass Reach (sight, south of the mire, Salt Hart guardian), and optional Hush Grove (burrow, behind the orchard). Six creatures — Pollen Bumble, Mossbell Toad, Cinder Newt, Ribbon Hare, Song Cricket, Salt Hart — with journal notes. Scent Trail and Cloud Hop are save flags on `little-fox-neon-v1`, not new traversal gates. The fox has a richer tail sway, ear flicks, jump squash-and-stretch, and dust puffs. `npm test` runs `tests/*.test.mjs`.

Main's greybox is live at https://usr-frank.github.io/Untitled-Browser-Game/. This branch does not merge to `main` automatically; it is open as a draft PR for review.

## Next up

Smoke-test on a real hardware WebGPU browser (desktop Chrome/Edge/Safari) and on a physical gamepad (hot-plug, rumble, both layouts, light on RT, heavy on RB). Then a human playtest of the new wings (Bellmeadow water gate, Saltglass veil and Salt Hart, the hush burrow, Scent Trail, Cloud Hop on the glass crack) and of combat feel (light/heavy timing, the combo routes, poise break on the Keeper and the Hart, parry window, Dash-Strike, Pounce, Burrow uppercut, Sight mark, glide strike, Moss Warden Phase-2, Charm/Synergy and modifier balance) before deciding whether to promote any piece into `SPEC.md`.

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
