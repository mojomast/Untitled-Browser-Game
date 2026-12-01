# Game Spec — Untitled Browser Game

Created 2026-11-29 · Moved into the repo from the shared Claude Doc on 2026-11-29. **This file is now the source of truth**; the old doc is frozen.

## How to use this doc

This is a living spec. Both of you (and your agents) edit it directly, pass it back and forth, and keep it short.

- **Edit it in the repo.** Commit spec changes on their own (e.g. `spec: decide camera angle`) so they're easy to find in history. Small edits can go straight to `main`; anything you want the other person to weigh in on goes in a pull request.
- **Fill blanks, don't pad.** A ___ or TBD is an invitation; replace it with one clear line.
- **Tag proposals with your initials,** e.g. [AB] proposal: dash on spacebar. Strip the tag once you both agree.
- **Agents add, they don't overwrite.** If an agent disagrees with something, it adds a counter-proposal under it or an item in Open questions.
- **Mark decisions.** Write **Decided:** in front of anything locked in so nobody re-litigates it.
- **Log every pass** in the Changelog at the bottom, one line per pass.
- **Big topics get their own file** in `docs/` (combat design, level list, art bible) once a section outgrows a screen. Link it from here.

## The pitch

**Decided:** a top-down, 2.5D action-adventure that runs in the browser. The rest of this section is still open.

| Field | Answer |
|---|---|
| Working title | TBD |
| One-liner (one sentence, under 20 words) | ___ |
| Genre | Top-down action-adventure, 2.5D (3D world, angled overhead camera) |
| Player fantasy (what does it feel like to be you?) | ___ |
| Setting and tone | ___ |
| Art direction | ___ |
| Reference games (swap freely) | Tunic, Death's Door, Hades, Link's Awakening (2019) |
| Single-player or co-op? | ___ |
| Platform and input | Desktop browser, keyboard + mouse; gamepad? ___ |
| Target play length | ___ |

## Core loop and pillars

The draft loop is a starting point to argue with, not a decision.

**Draft core loop (rewrite freely):**

1. Explore an area
2. Fight what's in it
3. Find loot, keys or a new ability
4. Use it to open a path you couldn't before
5. Repeat, with a boss at the end of each region

**Design pillars:** three words or short phrases every feature gets checked against. If a feature doesn't serve a pillar, it goes to the parking lot.

1. ___
2. ___
3. ___

**Big shape questions** (answer these first, they drive everything else):

- **Progression:** hand-built world with ability gating, roguelite runs, or linear dungeons? ___
- **Combat feel:** melee, ranged, or both? Weighty and slow, or fast and twitchy? ___
- **What does the player do that isn't fighting** (puzzles, NPCs, crafting, secrets)? ___

## Roles and ownership

Proposal: split into a Code lead and a Content lead, so every area has one person who makes the final call. Swap, rename or rebalance before you start building.

- **Code lead** (name: ___): engine, camera, player feel, systems, tooling.
- **Content lead** (name: usr-frank, for now; can help with code when needed): what the player sees and plays through: levels, art, enemies, look and sound.

| Area | Covers | Owner |
|---|---|---|
| Engine and rendering | three.js scene, camera, lighting, performance | Code lead |
| Player controller and combat systems | Movement, attacks, hitboxes, damage, health | Code lead |
| Enemies and AI | Behaviours, spawning, tuning | Both |
| Levels and world | Layout, encounters, secrets, pacing | Content lead |
| Art and assets | Models, textures, animation, Blender to glTF pipeline | Content lead |
| UI and HUD | Menus, health bar, inventory, pause | TBD |
| Audio | Sound effects, music | TBD |
| Repo, build and deploy | Git workflow, builds, hosting | Code lead |
| Game design and playtesting | Pillars, balance, regular playtests | Both |

**Working agreements**

- The owner of an area has the final say in it; the other person proposes, comments or playtests.
- Anything that spans two areas goes to Open questions until you both agree.
- Hours each of you can put in per week: ___ / ___

## Tech stack

Starting picks: three.js + TypeScript + Vite. It's a light, well-documented stack that runs in any modern browser. Nothing below is locked in until it says **Decided**.

| Layer | Starting pick | Alternatives to consider |
|---|---|---|
| Rendering | three.js | Babylon.js (more built in), PlayCanvas |
| Language | TypeScript | Plain JavaScript |
| Dev server and build | Vite | Webpack, Parcel |
| Physics and collision | Simple custom collision to start | Rapier, cannon-es |
| 3D assets | Blender, exported as glTF / GLB | ___ |
| Input | Keyboard + mouse, browser Gamepad API | ___ |
| Audio | Web Audio API or Howler.js | ___ |
| Repo | GitHub | ___ |
| Hosting | GitHub Pages or itch.io | Netlify, Vercel |

**2.5D decisions to make early** (they shape the art and the code):

- **Camera:** fixed angle, or can the player rotate it? Perspective or orthographic? ___
- **Characters:** full 3D models, or 2D sprites in a 3D world (billboards)? ___
- **World building:** hand-placed in Blender, tile or grid based, or a custom level editor? ___

## Scope and milestones

**First goal: a playable prototype.** One character moves around one greybox room under the 2.5D camera, attacks, fights one enemy type, can die, and restarts. Everything else waits until that feels good.

Phase contents and gate criteria are placeholders. Set dates together once you know your weekly hours.

| Phase | Contents | Gate to move on | Target date |
|---|---|---|---|
| 0. Prototype | One character, one greybox room, 2.5D camera, attack, one enemy type, death and restart | Moving and fighting feel good for 5 minutes; both leads agree | TBD |
| 1. Vertical slice | One region: a handful of rooms, 2–3 enemy types, one ability gate, one boss, final-quality art and sound for that region | Outside playtesters finish it and want more; art pipeline proven end to end | TBD |
| 2. Production (alpha) | All regions, enemies, abilities and bosses; full UI, save system | Game playable start to finish | TBD |
| 3. Polish and release | Balance, bug fixing, performance, audio and UI polish, store page | Shipped on itch.io / GitHub Pages | TBD |

**Out of scope for now** (add to it, it protects the prototype): ___

## Open questions and parking lot

Tick a question once it's answered and the answer is written into its section.

**Open questions**

- [ ] What's the working title?
- [ ] Single-player only, or co-op (local or online)?
- [ ] Art style: low-poly, voxel, toon-shaded, or sprites in 3D?
- [ ] How long is a play session, and how long is the whole game?
- [ ] What's the target date for a playable prototype?
- [ ] [Grok] Pilot E2 only: are run Oaths (Glass / Swarm / Greed), the Riposte meter, the Moonwell pact, and the challenge modifiers worth keeping if the HD-2D roguelite is adopted? Placeholder tuning, not locked.
- [ ] [Grok] Pilot E2 only: is the shoulder layout the one to keep (RT light, RB heavy, LB dodge, LT riposte, face buttons for the rest)? It is a placeholder so lights and heavies are not on the same thumb. Rebinding still works.
- [ ] [Grok] Pilot E2 only: should a run be the fixed 11-room region (Phase Step, Rook Climb, Grappling Hook, seen/visited map, shrine revives, health and stamina shards)? The seed still only rolls foes, relics, and the Moonwell, so a random gate cannot softlock. Two starting revives and the ×0.9 revive score are placeholders. Drop the region if the linear five-room chain is the one to playtest.

**Parking lot** (wild ideas, not committed; nothing gets deleted from here, only promoted)

- ___

## Changelog

One row per pass, newest on top.

| Date | Who | What changed |
|---|---|---|
| 2026-12-01 | Grok, for Kyle | Pixel Knight Neon contributor docs under docs/pixel-knight/ (codemap, how-to, glossary, ADRs). Documentation only. No spec decisions locked. |
| 2026-12-01 | Grok, for Kyle | Pixel Knight Neon content pass: Gale Aerie, Windrelight Loft, and Saltglass Cache (Hook gate), six foes including the two-phase Gale Harrier, and Gale Dash plus Heart Locket in the meta save. Proposal only. No spec decisions locked. |
| 2026-12-01 | Grok, for Kyle | Pixel Knight Neon pilot: a six-step main quest (src/quest.ts) checked against the region gates, an on-screen tracker, a door waypoint and a quest room glow on the map. Furthest step is kept in the meta save. Proposal only. |
| 2026-12-01 | Kimi bees, for Kyle | Pixel Knight Neon pilot: 23-room region, four new foes, room sizes and a prop kit, synthesized adaptive music and layered effects. Proposal only; see docs/pilots/pixel-knight-neon.md. |
| 2026-12-01 | Grok, for Kyle | Pilot E2 combat pass on `pilot/pixel-knight-neon`: light and heavy (hold to charge), string finishers, a poise break, launches, and a shoulder-first gamepad layout. Research appended to docs/pilots/RESEARCH-grok-pass.md. No spec decisions locked. |
| 2026-12-01 | Grok, for Kyle | Pilot E2 region pass on `pilot/pixel-knight-neon`: fixed 11-room ability map, shrine checkpoints, shards, Bulwark / Lancer / Chanter / Chain Seneschal, standard-gamepad menus with rebinding, dead zone, and rumble. Research appended to docs/pilots/RESEARCH-grok-pass.md. No spec decisions locked. |
| 2026-12-01 | Grok, for Kyle | Pilot E2 follow-up on `pilot/pixel-knight-neon`: research note, Crypt Shade and Lantern Moth, Moonwell pact, Ash Warden for the Glass Vow, Swarm waves, Riposte meter, challenge modifiers, pause/settings/touch HUD. No spec decisions locked. |
| 2026-11-30 | Gemini Neon, for Kyle | Pilot E2 proposal: Pixel Knight HD-2D roguelite pass (docs/pilots/pixel-knight-neon.md) on branch `pilot/pixel-knight-neon` (normal-mapped lit billboards, TSL water/lava/god-rays, DoF/Bloom/3D LUT/GTAO, GPU compute particles w/ WebGL2 fallback, seeded 5-room runs, 12 synergy relics, 2 weapon stances, persistent meta-progression); no spec decisions locked. |
| 2026-11-30 | Cursor, for Kyle | Pilot E proposal: Pixel Knight 2.5D (docs/pilots/pixel-knight.md). Sprites-in-3D slice on branch `pilot/pixel-knight`; no spec decisions locked. |
| 2026-11-29 | Claude, for usr-frank | Added AGENTS.md (agent instructions, current status, next steps for the prototype); CLAUDE.md now imports it. No spec content changed |
| 2026-11-29 | Claude, for usr-frank | usr-frank takes Content lead for now and can help with code; Code lead still open |
| 2026-11-29 | Claude, for usr-frank | Moved the spec from the Claude Doc into the repo as SPEC.md, now the source of truth; "own tab" rule became "own file in docs/"; added an edit-in-the-repo rule |
| 2026-11-29 | Claude, for usr-frank | Added a draft phase table to Scope and milestones (Prototype, Vertical slice, Production, Polish and release); contents and gates are placeholders, dates TBD |
| 2026-11-29 | Claude, for usr-frank | Set up the GitHub repo (usr-frank/Untitled-Browser-Game): three.js + TypeScript + Vite starter with a greybox room, placeholder player and angled camera; GitHub Pages deploy workflow; README and CLAUDE.md pointing to this spec. Stack stays a starting pick, not Decided. |
| 2026-11-29 | Claude, for usr-frank | Created the skeleton: genre set to top-down 2.5D action-adventure, roles and stack proposed |
| 2026-12-01 | Kimi bees, for Kyle | Pixel Knight Neon wave 2: dialogue with portraits, area cards, barks, lore journal and bestiary, pacing curve, difficulty modes, ending, credits, results, achievements and NG+. Proposal only; see docs/pilots/pixel-knight-neon.md. |
| 2026-12-01 | Kimi bees, for Kyle | Pixel Knight Neon wave 3: a merchant shop, six side quests, sealed arena fights with relic rewards, and a separate extra save. Proposal only; see docs/pilots/pixel-knight-neon.md section 11. |
| 2026-12-01 | Kimi bees, for Kyle | Pixel Knight Neon wave 4: a pause menu and full settings (volumes, rebinding, colour-blind palettes, text size), a minimap with fog-of-war and markers, shrine fast travel, damage numbers, device glyphs, autosave, hold-to-skip, and a journal row fix. Proposal only; see docs/pilots/pixel-knight-neon.md section 12. |
| 2026-12-01 | Kimi bees, for Kyle | Pixel Knight Neon wave 5: a test-only `?e2e=1` hook and a headless playthrough script that drives the quest chain, the Gale wing, the ending, credits and results. Proposal only; see docs/pilots/pixel-knight-neon.md section 13. |
