# Pilot E2 — Pixel Knight (Gemini Neon pass)

**This is a proposal, not a decision.** Branched from `pilot/pixel-knight` onto `pilot/pixel-knight-neon`, it tests how far a browser-native **HD-2D roguelite action-adventure** can be pushed on **three.js r187** (`WebGPURenderer` + `TSL` + `RenderPipeline` with automatic WebGL2 fallback) while staying subpath-safe for GitHub Pages (`/Untitled-Browser-Game/pilots/pixel-knight-neon/`). Nothing in `SPEC.md` is locked by this pilot.

---

## 1. Late-2026 Research & Design Findings

### 1a. Top-Down 2.5D Action-Roguelite Game Design

- **Tight Combat Feel (Input Buffering, Cancel Windows, Hitstop):**
  - Action-roguelites feel sluggish when inputs pressed during recovery frames are dropped. A single-slot **input buffer (~0.15s)** that queues the next swing, spin, javelin, or dodge — paired with **dodge-cancel out of attack recovery** and generous mid-roll **invulnerability frames (i-frames)** — gives crisp responsiveness without requiring frame-perfect inputs ([Standard of Iron RPG Playability](https://adamdjellouli.com/articles/standard_of_iron/rpg_playability); [Fantasy Strike Accessibility Notes](https://www.fantasystrike.com/accessibility)).
  - **Hitstop (1–4 frames)** on heavy strikes, crits, and kills, immediately followed by a subtle post-hit timescale dip and directional knockback, communicates impact weight while preserving combo flow ([Dead Cells Game Feel & Juice](https://teemo.dev/game-design/dead-cells/systems/game-feel-and-juice/); [Dead Cells Controls & Combat](https://teemo.dev/game-design/dead-cells/systems/controls-and-combat/)).
  - Readable enemy attacks rely on distinct **pre-impact telegraphs** (color/bloom flash + ground danger lanes, slam discs, or safe-center rings) so players read threats spatially rather than memorizing hidden frames.
- **Verb-Socket Build Synergies:**
  - Rather than diluting runs with flat "+5% damage" pickups, top modern roguelites treat a small set of core player verbs (`Attack`, `Spin`, `Dash`, `Javelin`/Cast) as **upgrade sockets** that mutate behavior and trigger cross-verb interactions: status appliers (`Burn`, `Chill`, `Shock`) feeding detonators (`Thermal Shock` shatter nova on Burn + Chill, `Executioner's Fang` guaranteed crits on afflicted targets) plus environmental payoffs like **Wall Slams** ([Hades Core Loop & Combat Inputs](https://teemo.dev/game-design/hades/systems/core-loop-and-combat-inputs/)).
  - Highlighting active synergies directly on reward cards lets players make meaningful build decisions on their very first run.
- **Run Structure, Replayability, Onboarding & Accessibility:**
  - Short, bounded multi-room runs with **reward-labeled branching doors** create tactical risk/reward routing (combat arena vs. magma hazard vs. puzzle vault vs. healing sanctuary vs. elite gauntlet) leading into a signature boss ([Slay the Spire 2 Core Loop](https://teemo.dev/game-design/slay-the-spire-2/systems/core-loop/)).
  - **Deterministic seeded runs** with a shared **Daily Seed** (`DAILY-YYYY-MM-DD`) and custom seed entry provide instant community replayability ([Slay the Spire 2 Ascension & Modes](https://teemo.dev/game-design/slay-the-spire-2/systems/ascension-and-modes/)).
  - **Persistent meta-progression** (Ember Shards spent in the Sanctuary on Vitality, Keen Edge, Swift Boots, Arcane Quiver, Aegis Ward) softens early failure without gating core mechanics, while **contextual HUD prompts** replace modal tutorial walls ([Hades Onboarding & First Session](https://teemo.dev/game-design/hades/systems/onboarding-and-first-session/)).
  - Modern accessibility baselines include an opt-in **Assist Mode** (damage reduction inspired by Hades II's God Mode), **Soft Screen Shake**, **High-Contrast Telegraphs**, **Mute**, and full **Gamepad** support ([Hades II Accessibility Review, Can I Play That?, Nov 2025](https://caniplaythat.com/2025/11/05/hades-ii-accessibility-review/)).

### 1b. Three.js r180–r187 (Late 2026) & HD-2D Rendering Techniques

- **Unified WebGPU + TSL + WebGL2 Fallback (`three/webgpu`, `three/tsl`):**
  - Three.js r185–r187 consolidates around `WebGPURenderer` with TSL (Three.js Shading Language) node graphs that compile to WGSL on WebGPU and GLSL 3.0 on WebGL2 from the exact same TypeScript code, and `RenderPipeline` replacing the legacy `EffectComposer` ([Three.js WebGPU Post-Processing Manual](https://threejs.org/manual/pages/webgpu-postprocessing.html)).
  - **r185–r187 highlights:**
    - `r185` (June/July 2026): Forward+ **Clustered Lighting** replaces `TiledLighting`; cosine-weighted `GTAONode` integration (PR #33654); half-float `SSGINode`.
    - `r186` (Sept 2026): `SunLight` cascaded shadows; **`PCFSoftShadowMap` removed** in favor of `PCFShadowMap`; quadratic ray stepping in `GTAONode` (PR #33895); `RG11B10` `SSGINode` target (PR #33822); `compileComputeAsync()` ([Three.js Releases](https://github.com/mrdoob/three.js/releases)).
    - `r187` (Oct 30, 2026): `ClusteredLighting` adds spot lights and WebGL2 fallback (PR #34978); cube-render-target PMREM (`CubeUVReflectionMapping` removed, PR #34585); EON rough-diffuse BRDF (PR #34379); `pixelationPass()` takes plain `Number` pixel size (PR #34543); TSL `isBackgroundDepth()` & `lensDirt` ([Three.js r187 Release Notes](https://github.com/mrdoob/three.js/releases/tag/r187)).
- **MRT Post-Processing & HDR Grading (`RenderPipeline`):**
  - Using `pass(scene, camera)` with `setMRT(mrt({ output, normal: packNormalToRGB(normalView) }))` (with `UnsignedByteType` on the normal attachment to cut bandwidth) powers half-resolution screen-space **GTAO** (`ao()` from `GTAONode.js`), HDR **Selective Bloom** (`bloom()` from `BloomNode.js`), **3D LUT color grading** (`lut3D()` from `Lut3DNode.js` — requiring `pipeline.outputColorTransform = false` and explicit `renderOutput()` before LUT sampling), plus `pixelationPass` and `CRT` nodes ([Three.js `webgpu_postprocessing_ssgi`](https://threejs.org/examples/webgpu_postprocessing_ssgi.html)).
- **GPU Compute Particles with WebGL2 Fallback:**
  - On WebGPU, `StorageInstancedBufferAttribute` + `storage()` + `Fn(...).compute(count)` executed via `renderer.compute()` updates ambient particles entirely on the GPU without CPU readback ([Three.js `webgpu_tsl_vfx_linkedparticles`](https://threejs.org/examples/webgpu_tsl_vfx_linkedparticles.html); [Three.js Resources — WebGPU Compute Shaders](https://threejsresources.com/webgpu/compute-shaders)). Checking `renderer.backend.isWebGPUBackend` allows a clean zero-allocation instanced fallback on WebGL2.
- **HD-2D Octopath-Style Lit Pixel Sprites:**
  - Classic HD-2D combines crisp nearest-filtered pixel sprites with real PBR scene lighting, dynamic torch shadows, volumetric god-ray shafts, tilt-shift depth-of-field centered on the hero's screen plane, warm-vs-cool split-tone grading, and HDR bloom ([HD-2D Web Lab Notes](https://tommyato.com/labs/hd2d/); [HD-2D Style Reference](https://github.com/lemomo-ai/lemo-opuscar/blob/main/styles/hd-2d/DEMO.md)).
  - To make flat 2D sprites catch directional moonlight and flickering warm torchlight convincingly, tangent-space **normal maps** are generated directly from each sprite's alpha silhouette ("pillow" Chamfer distance field) blended with a 3×3 Sobel shading relief gradient ([SpriteKiln Normal-Map Pipeline](https://github.com/brunocpf/spritekiln)), then rotated by camera yaw into view space (`transformNormalToView`) with horizontal `flipU` sign inversion inside `MeshStandardNodeMaterial`.

---

## 2. What Was Built in Pilot E2

### Cutting-Edge HD-2D Graphics (`src/assets.ts`, `src/billboard.ts`, `src/materials.ts`, `src/particles.ts`, `src/post.ts`)

| System | Implementation | Where |
|---|---|---|
| **Normal-Mapped Lit Pixel Sprites** | Procedural tangent-space normal maps (two-pass Chamfer silhouette pillow + 3×3 Sobel relief) uploaded as linear `CanvasTexture`s; sampled in `MeshStandardNodeMaterial` with `flipU` normal-X inversion, yaw-aligned `transformNormalToView`, alpha-tested shadows, HDR `emissiveNode` flashes/auras, and TSL wind sway for foliage. | `src/assets.ts`, `src/billboard.ts` |
| **Dynamic Torch Shadows & God-Rays** | Shadow-casting directional moonlight + real-time shadow-casting flickering `PointLight` torches (quality-scaled) + additive TSL volumetric Fresnel god-ray shafts with animated drifting dust. | `src/rooms.ts`, `src/materials.ts` |
| **TSL Procedural Water & Lava** | Pixel-quantized procedural TSL `MeshStandardNodeMaterial` for shimmering caustic water with shoreline foam (Courtyard, Flooded Cloister) and domain-warped glowing molten lava veins that feed HDR bloom (Magma Forge). | `src/materials.ts` |
| **GPU Compute + Fallback Particles** | Dual-path `ParticleSystem`: WebGPU `StorageInstancedBufferAttribute` + `Fn(...).compute()` ambient dust/embers via `renderer.compute()`; automatic `InstancedBufferAttribute` fallback on WebGL2; plus HDR bouncing burst sparks, crit bursts, frost/burn/heal bursts, and loot glints. | `src/particles.ts` |
| **HD-2D `RenderPipeline` Post** | Selective HDR `bloom()`, custom TSL 8-tap golden-angle **Tilt-Shift DoF** locked to the hero's projected screen height, procedural 16³ `Data3DTexture` amber-teal **3D LUT** (`outputColorTransform = false` + `renderOutput()` -> `lut3D()`), optional half-res MRT **GTAO** on `Ultra`, plus `pixelationPass` and `CRT` picture styles. | `src/post.ts` |
| **Quality & Style Controls** | Quality presets (`V` or HUD): `Low`, `Med`, `High` (default), `Ultra` (adds MRT half-res GTAO + 2048px shadows + 2 shadow torches). Picture styles (`P` or HUD): `HD-2D`, `HD-2D Pixel`, `Retro CRT`, `Clean`. | `src/post.ts`, `src/game.ts` |

### Roguelite Gameplay Depth (`src/rooms.ts`, `src/relics.ts`, `src/enemy.ts`, `src/player.ts`, `src/meta.ts`, `src/input.ts`)

- **Seeded 5-Room Runs & Daily Seed (`src/rng.ts`, `src/rooms.ts`):** Deterministic Mulberry32 PRNG driving room branching, enemy rosters, elites, and relic offers. Defaults to `DAILY-YYYY-MM-DD` with custom seed & random seed buttons. Seven room archetypes: `Sunlit Courtyard`, `Flooded Cloister`, `Magma Forge` (lava hazards), `Vault of the Plate` (push-crate puzzle + chest), `Sanctuary Campfire` (heal / max HP / random relic altar), `Elite Gauntlet`, and `Boss Sanctum`. Branching north exit portals display projected next-room labels & reward tags.
- **5 Enemy Archetypes + Elites (`src/enemy.ts`):** Armored Beetle (telegraphed charge lane), Bone Stalker Skeleton (fast lunging slash lane), Ember Wisp (hovering ranged firebolt caster — bolts are melee-deflectable!), Stone Golem (heavy AoE slam disc), and the **Sovereign Beetle** boss (charge + shockwave annulus with safe inner ring + minion summons). Elite variants gain extra HP, speed, and golden HDR aura.
- **2 Weapon Stances + Alt Ability (`src/player.ts`, `src/projectiles.ts`, `src/tune.ts`):** Swap freely (`Tab` / `C` / Gamepad `LB`) between **Knight Broadsword** (fast 3-hit combo, wide arc) and **Storm Halberd** (long-reach thrust + sweeping heavy cleaves). Plus **Whirlwind Spin** (`RMB` / `K`), **Runic Javelin** piercing/ricocheting cast (`E` / `L` / `MMB`), **Dodge Roll** with attack-recovery cancel, **i-frames**, **Perfect Dodge** slow-mo + Haste, and **Dash-Strike**.
- **12 Verb-Socket Relics & Synergies (`src/relics.ts`):** `Cinder Edge`, `Glacial Signet`, `Storm Coil`, `Thermal Shock` (Burn + Chill shatter nova), `Executioner's Fang` (guaranteed crits on statused foes), `Phantom Cloak`, `Vampiric Chalice`, `Aegis Crest`, `Ricochet Rune`, `Whirlwind Talisman`, `Heavy Gauntlets` (+Wall Slam bonus), and `Greed Crown`. Reward modals automatically highlight **Synergy** cards matching your current build.
- **Persistent Meta-Progression & Scoring (`src/meta.ts`, `src/hud.ts`):** Saved to `localStorage` (`pixel_knight_neon_meta_v1`): Ember Shards, 5 Sanctuary upgrades (`Vitality`, `Keen Edge`, `Swift Boots`, `Arcane Quiver`, `Aegis Ward`), best score, per-day Daily Best, run count, wins, and max combo. Live combo multiplier bar, floating combat numbers, and End-of-Run Recap modal.
- **Controls, Gamepad & Accessibility (`src/input.ts`, `src/hud.ts`):** Keyboard + mouse + HTML5 Gamepad API (left stick move, right stick aim, face/shoulder combat & menu selection), plus Options drawer with **Soft Shake**, **Assist Mode (-35% dmg taken)**, **High-Contrast Telegraphs**, and **Audio Mute**.

### Assets (`public/px/`, `CREDITS.md`)

- Pulled 44 additional lean MIT-licensed `pixel_32` PNGs (~110 KB total) from Kyle's [`mojomast/assetrizz`](https://github.com/mojomast/assetrizz) (`skeleton`, `wisp`, `golem`, `altar`, `campfire`, `crystal`, `lamppost`, `oak_tree`, `lantern_tree`, `berry_bush`, `brick`, VFX `bolt`/`ice`/`heal`, and 15 relic/weapon icons). All asset paths resolve via `import.meta.env.BASE_URL` for subpath-safe GitHub Pages deploys.

---

## 3. Controls

| Input | Action |
|---|---|
| `WASD` / Arrows / Left Stick | Move |
| Mouse / Right Stick | Aim attacks & javelin |
| `LMB` / `J` / `F` / Gamepad `A`/`X` | 3-hit combo melee (or Dash-Strike out of dodge) |
| `RMB` / `K` / Gamepad `B` | Whirlwind Spin (360° AoE) |
| `Space` / `Shift` / Gamepad `LT` | Dodge Roll (cancels attack recovery; mid-roll i-frames) |
| `E` / `L` / `MMB` / Gamepad `Y`/`RB` | Runic Javelin (piercing ranged cast) |
| `Tab` / `C` / Gamepad `LB` | Swap Weapon Stance (Knight Broadsword ↔ Storm Halberd) |
| `1` / `2` / `3` / Click / D-Pad | Pick Relic or Sanctuary blessing |
| `P` | Cycle Picture Style (`HD-2D`, `HD-2D Pixel`, `Retro CRT`, `Clean`) |
| `V` | Cycle Quality Preset (`Low`, `Med`, `High`, `Ultra` + GTAO) |
| `R` | Restart current seed run |

---

## 4. Verification & Renderer Backend Report

- **Subpath-Safe Builds:** Both `npm run build` and `npm run build -- --base /Untitled-Browser-Game/pilots/pixel-knight-neon/` compiled cleanly (`tsc --noEmit` + `vite build`, 0 TypeScript or bundler errors).
- **Renderer Path Used in Verification:** Headless Chrome 157 on this Linux VM (SwiftShader ANGLE, no hardware Vulkan/WebGPU adapter) **automatically fell back from `WebGPURenderer` to WebGL2** (`backend: "WebGL2"`, `isComputeParticles: false` -> instanced fallback path) without `?gl=1`, with **0 console or shader errors**.
- **Tested in Browser:**
  - Verified all 4 Quality presets (`Low`, `Med`, `High`, **`Ultra` with MRT half-res `GTAONode`**) and all 4 Picture styles (`HD-2D`, `HD-2D Pixel`, `Retro CRT`, `Clean`) at runtime with **0 errors**.
  - Played full multi-room Daily Seed (`DAILY-2026-11-30`) runs end-to-end: cleared Sunlit Courtyard, Flooded Cloister, and Magma Forge/Boss rooms; verified combo hits, Whirlwind Spin, Runic Javelin, weapon stance swap (`Knight Broadsword` ↔ `Storm Halberd`), 3-card Relic modal & Synergy picking (`Phantom Cloak`, `Storm Coil`), End-of-Run Recap, Options accessibility toggles (`Assist Mode`, `High-Contrast Telegraphs`), and `localStorage` meta-progression persistence (`Vitality 1/3` purchased with earned Ember Shards and confirmed active as `7/7 HP` after a hard page reload).

---

## 5. Remaining Gaps & Next Steps

- **Real WebGPU Hardware Verification:** The WebGPU `renderer.compute()` ambient particle shader path and native WGSL compilation are implemented and typechecked, but this VM lacked a Vulkan/WebGPU adapter; test on a desktop WebGPU browser (Chrome/Edge/Safari on macOS/Windows) to benchmark `Ultra` (GTAO + compute particles) at 60fps.
- **Audio & Sprite Animation:** Audio remains synthesized Web Audio cues; character walk/attack animations still use procedural hop/swing transforms + flipbook VFX over single-frame per-facing sprites.
- **Gamepad Hardware Playtest:** HTML5 Gamepad polling and deadzones are wired in `src/input.ts` and ready for physical controller verification.
- **Chunk Splitting:** The bundled `three/webgpu` chunk is ~942 KB minified (~266 KB gzipped); lazy-loading optional post-processing passes (`GTAONode`, `CRT`) could trim initial download size further if this pilot is chosen for Phase 1.

---

## 6. Grok pass (2026-12-01)

Builds on the systems above. Findings: [RESEARCH-grok-pass.md](RESEARCH-grok-pass.md). Nothing here locks `SPEC.md`.

- **Foes:** Crypt Shade (lane, then a blink-slash from behind) and Lantern Moth (plants a ground disc, then detonates it). Glass Vow replaces the Sovereign with the **Ash Warden** (golem-scaled boss, slam/nova/charge, one moth summon at half health).
- **Moonwell:** a quiet room. Drink a seeded pact (boon and curse) or break the seal and fight for a clean relic.
- **Oaths and modifiers:** Unbound, Glass Vow, Swarm Pact (extra foe, then a second wave), Greed Pact (stingy sanctuary, more shards). Optional Thick Shell, Keen Hunt, and Blood Price. Saved in `localStorage`.
- **Riposte:** a focus meter filled by hits and perfect dodges, spent with Q. Mirror Sigil relic and two Sanctuary upgrades (Riposte Drill, Oath Brand) tie into it.
- **HUD:** tabbed title, pause that freezes the sim (Esc / Start / button), volume, reduced motion, large HUD, replayable hints, touch stick on narrow or coarse pointers, letter grade on the results screen. New gameplay stays on the CPU so the WebGL2 particle fallback is unchanged.

## 7. Region and controller (2026-12-01, still a proposal)

The title screen still shows the courtyard. A started run walks a fixed 11-room graph: Phase Step, Rook Climb, and Grappling Hook gate the critical path, the Chain Seneschal opens a shortcut from the far side, and health/stamina shards persist in the Sanctuary meta. Oaths, modifiers, relics, and the Moonwell still roll from the seed. The map is a seen/visited chart. Shrines are checkpoints with two revives. A standard gamepad can run the title, pause, settings, modals, map, and recap. Bindings are remappable. Prompts follow the last device. Dead zone and rumble are settings. Research is appended in [RESEARCH-grok-pass.md](RESEARCH-grok-pass.md). None of this is locked.

## 8. Light, heavy, and poise (2026-12-01, still a proposal)

Lights and heavies are separate buttons. A light string, a light-light-heavy launch, a heavy-light crush, a second heavy slam, a dash attack, and a held charge are the routes. Each foe has a poise meter. Heavies and a riposte fill it. BREAK is a short punish, and a launch pops them up. The default pad puts light on RT, heavy on RB, dodge on LB, and riposte on LT so the rhythm is not all on one thumb. Rebinding still works. Research is in the same notes file. None of this is locked.

## 9. Kimi bee pass: bigger region, new foes, procedural sound (2026-12-01, still a proposal)

[Bees] for Kyle. The region grows from 11 to 23 rooms. Four new wings hang off the old map behind Phase, Climb, and Hook gates, so old rooms pay off on a revisit. Each wing has a landmark set-piece room, a quiet room, a secret, and a shortcut that opens from the far side. A second Seneschal guards one wing. Rooms come in normal, large (about 1.6x the floor), and grand (about 2.5x) sizes. A seeded low-poly prop kit (InstancedMesh per prop, one shared material) dresses each room, and each room builds its landmark from primitives. Four new foes join, each with its own tell and counter: the Hex Acolyte (rune circles), the Gargoyle (dormant statue, dive slam), the Ember Mite (packs), and the Prism Sentinel (beam lane, deflects from the front). Music is synthesized in the browser: a per-area theme on a lookahead sequencer, with pad, bass, percussion, and lead layers that fade with combat intensity, plus stingers and ducking. Effects are layered voices with small random variation, through one compressed and limited bus. Settings add Music and Effects sliders. Research is in [RESEARCH-kimi-swarm.md](RESEARCH-kimi-swarm.md); pure-logic tests are in `tests/` (`node --experimental-strip-types --test tests/*.test.mjs`). None of this is locked.

## 10. Wave 2: story, journal, difficulty, and an ending (2026-12-01, still a proposal)

Kimi bees for Kyle (t106u). Research: [RESEARCH-kimi-swarm.md](RESEARCH-kimi-swarm.md) sections 5-8.

- **Story delivery:** a first-run intro (letterboxed slides, Esc skips), then a dialogue panel with pixel portraits from Kyle's [assetrizz](https://github.com/mojomast/assetrizz) (MIT) and typewriter text at 45 chars/s. The first press finishes the line, the next one moves on, and nothing advances on a timer. Every quest step has a start scene and a payoff, so the story follows the objectives. The world pauses while someone is talking.
- **Area title cards** the first time you enter each of the 23 rooms. **NPCs with barks** (cooldown, no repeats, quiet once you have talked to them).
- **Lore and journal (B / toolbar):** 14+ lore pages placed in rooms, a hunter's bestiary that unlocks notes at 1/4/10 kills, a stats tab, and a completion %.
- **Pacing:** a designed intensity curve with rest rooms that never spawn foes, a reward at least every 3 rooms along the quest line, and a short calm music hold after peak fights.
- **Difficulty:** Story / Normal / Hard (Options). Story and Hard change telegraph length and damage, not only HP. Normal plays as before.
- **Ending:** the Sovereign's fall plays the ending, then credits, then a results card (rank, time, foes, lore, completion, new achievements) with **New Game+** (tougher foes, elites, remixed spawns) or Title.
- **Achievements:** 12+, none for just starting. Toasts in play and a list on the title screen.

## 11. Wave 3: merchant, side quests, and arena fights (2026-12-01, still a proposal)

Kimi bees for Kyle (t108u/t109u). Research: [RESEARCH-kimi-swarm.md](RESEARCH-kimi-swarm.md). Not a SPEC lock.

- **Merchant.** Mira keeps a lantern shelf in the Lantern Sanctuary. Talk to her to open a shop panel. Eight items, paid in the run's shards: Hearth Tonic, Aegis Draught, Riposte Philtre, Whetted Edge, Keen Eye Sigil, Giantheart Charm, Chart of Halls and Lore Compass. They give heals, a hit shield, riposte charge, more damage, crits, max HP, a revealed map, and a pointer to lore. Shards you spend are not banked at the end of the run. Trinkets stay between runs.
- **Side quests.** Six optional quests from the story cast: Beetle Tally, Hearth Stories, Pilgrimage to the Tide, Silence the Choir, The Gauntlet Vow, A Lamp for the Chapel. Accept, progress, and turn-in run through a pure status machine. Givers show a "!" when a quest is offered or ready, and the quest tracker lists active side quests under the main quest.
- **Arena fights.** Set-piece rooms (Carillon Lockdown, The Third Bell Drill, Skybridge Last Watch and more). After you step past the room centre, the doors seal, waves spawn with a short telegraph, and the doors open when the last wave falls. Each fight gives shards and a relic. Dying or leaving resets the fight.
- **Save.** Shop, quest, and arena progress live in a separate `pixel-knight-neon-extra-v1` save. A broken or missing save loads as empty and never touches the main save.
- **Wave 4 modules landed with this build, not wired in yet:** settings (volume, key rebinding, colour-blind palettes, text size), fog-of-war, map markers, fast travel, minimap, damage numbers, controller glyphs, autosave, hold-to-skip. They are wired in the next pass.
- **Checks.** Headless only: strict tsc, `node --test` (85 pass), a vite build at the pilot base, and a Playwright smoke of title, intro, play, and journal with no page errors. One coordinator fix on top of the bee patch: a strict-type guard on an area id in the side-quest toast.

## 12. Wave 4: settings, map, fast travel, and quality of life (2026-12-01, still a proposal)

Kimi swarm bees for Kyle (t109u). Not a SPEC lock.

- **Pause menu and settings.** Esc or Start pauses. The pause menu and a new HUD **Settings** button open a four-tab settings screen: Audio (master, music, and effects volume), Controls (rebind every keyboard action, reset to defaults), Display (screen shake, damage numbers, quest tracker, glyph style), and Accessibility (colour-blind palettes, text size, reduced motion, hold-to-skip). Settings apply right away and are saved under `pixel-knight-neon-settings-v1`. UI moves and confirms play small procedural blips. There are no sound files.
- **Map.** A minimap with fog-of-war over the rooms you have seen, plus markers for the quest target, the merchant, shrines, and found lore. M opens the full map, which is now placed clear of the HUD panels instead of under them. You can drop custom pins. At an unlocked shrine, the full map lists the other unlocked shrines for fast travel. Fast travel is refused while foes are alive.
- **Quality of life.** Optional floating damage numbers. Key and button prompts follow the last device used, or the glyph style you pick. Autosave runs on room changes, quest beats, purchases, and arena clears, with a save badge. The intro, ending, and credits skip on a 1-second hold with a progress ring.
- **Fixes.** Journal Lore rows have a fixed height with ellipsis, so titles and area labels no longer overlap.
- **Checks.** Headless only: strict tsc, `node --test` (87 pass), a vite build at the pilot base, and a Playwright smoke of the pause menu, settings menu, full map, and journal with no page errors. The first bee attempt hit a model error and left no patch. The retry is what landed.

## 13. Wave 5: end-to-end playthrough (2026-12-01, still a proposal)

Kimi swarm bees for Kyle. Not a SPEC lock.

- **E2E script.** `scripts/e2e-playthrough.mjs <url>` loads the build with `?e2e=1`, starts a fresh run and drives all six quest steps. Before the final boss it visits the Gale wing: the Gale Harrier miniboss, Gale Dash in the Windrelight Loft and the Heart Locket in the Saltglass Cache. It then checks the ending, credits and results screens. Run it against `vite preview --base <pilot path>` with `PLAYWRIGHT_FROM` and `CHROME_PATH` set. The hook only exists with `?e2e=1`.
- **What the run found.** The Chain Belfry and Bell Chain Spire quests finish only after their sealed arena fights, and an arena starts only once the knight is away from the room entry. The first script version left the knight at the entry, so the arena never began. The hook now models walking in from the edge. Under software rendering the game runs at about 2 frames a second, so one arena takes about two minutes; the script allows 4 minutes per step.
- **Checks.** Headless only: strict tsc, `node --test` (90 pass), a vite build at the pilot base, and the E2E playthrough, which reaches the ending, credits and results with no page errors. The hook teleports and calls quest actions directly, so it proves the quest chain is wired, not that it is comfortable to play by hand.
