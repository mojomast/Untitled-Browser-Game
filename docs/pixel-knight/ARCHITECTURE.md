# Pixel Knight Neon architecture

Codemap for the pilot. It answers two questions: where a behavior lives, and what the file you have open is for. Behavior details stay in the source. Task steps are in [HOWTO.md](./HOWTO.md). Words are in [GLOSSARY.md](./GLOSSARY.md).

Stack: TypeScript strict, Vite, three.js 0.187.0 (`three/webgpu`, `three/tsl`). Entry is `src/main.ts`. The Pages path is `/Untitled-Browser-Game/pilots/pixel-knight-neon/`.

## Entry points

`index.html` is the HUD shell (the `#hud` tree and its CSS). `src/main.ts` calls `bindHud` (`src/hud.ts`) and then `createGame` (`src/game.ts`). `createGame` returns the `Game` object `main.ts` closes over: `startRun`, `startDaily`, `restart`, grade and quality setters, meta purchases, pause, and the touch stick.

`createGame` is one function. `enterArea`, `loadRoom`, `sim`, `frame`, `startRun`, `finishRun`, `applyShopEffect`, `updateArena`, and `castGrapple` are closures inside it. Search for the name. They are not exported.

## Game loop

`renderer.setAnimationLoop(frame)` drives the page.

1. `frame` clamps the raw delta, runs `tickAudio` and `dialogue.update`, and shortens `real` time while `slowmoT` is set. Reduced motion clears slow-mo and hitstop.
2. If the settings menu, an end screen, the journal, the shop, the map, or the title is up, `frame` routes `input.edges()` into that UI and calls `post.pipeline.render()`. It does not call `sim`.
3. Otherwise it buffers attack, heavy, dodge, spin, and javelin on `Buttons` (`TUNE.buffer` is 0.15s) and calls `castRiposte` or `castGrapple` on those edges.
4. While `hitstop` is above zero, `sim` does not run. Otherwise `frame` accumulates time and calls `sim(TUNE.step, aim)` up to five times. `TUNE.step` is `1/60` (`src/tune.ts`).
5. `sync` poses the billboards and the camera. `post.pipeline.render()` presents. `input.endFrame()` clears one-shot edges.

`sim` steps lava timers and push blocks, calls `updatePlayer`, applies Phase Step and Gale Dash overlap damage, resolves crates, talks to nearby NPCs, picks up lore, then `updateEnemy` and `ProjectileManager`. `damageEnemy` and `applyPlayerHurt` are the strike and hurt closures. Door overlaps call `enterArea(link.to, opposite(link.dir))` when `linkPassable` says the gate is open.

## Run state

`startRun` (and `startDaily`, which passes `getDailySeed()`) closes menus, resets score, combo, verbs, visited, cleared, and shortcuts, keeps trinket ids in the wallet, may play `showIntro`, and calls `enterArea('courtyard', null)`. The title screen before that is a non-playing `loadRoom` of the courtyard.

`enterArea` looks up `areaById`, calls `audio.setArea`, `makeBlueprint`, and `buildRoom`, then pushes grant, shrine, secret, and `GEAR_PLACEMENTS` extras. `addStoryToRoom` places NPC markers and `LORE` pages. `rulesFor` copies the oath, the modifiers, and `foeBudget` onto `RoomRules`.

`tickQuest` uses `questIndex`. A cleared miniboss or the sanctum boss flows through `finishRun`. A win banks leftover run shards with `recordRunResult`, zeros the wallet, and `presentEnding` runs `showEnding`, `showCredits`, and `showStats`. The `ngplus` choice increments `save.cycle` and calls `startRun` again. Death uses `tryRevive` back to `checkpoint` until the revives are gone.

`auditReachability()` runs once at boot. A non-empty list is shown on the title as `Map audit: ...`.

## Save keys

Parsers return a default on missing or broken JSON. The hyphen keys and the underscore keys are both live. See [adr/0002-separate-save-keys.md](./adr/0002-separate-save-keys.md).

| Key | Constant | Module | Holds |
|---|---|---|---|
| `pixel_knight_neon_meta_v1` | `META_KEY` | `src/meta.ts` | Purse, upgrade ranks, health and stamina shards, gear, best score |
| `pixel_knight_neon_opts_v1` | `OPTS_KEY` | `src/meta.ts` | `AccessibilityOpts` (assist, shake, rumble, dead zone, mute) |
| `pixel_knight_neon_binds_v2` | `BIND_KEY` | `src/pad.ts` | Gamepad `Binds` for `armRebind` |
| `pixel_knight_neon_setup_v1` | `SETUP_KEY` | `src/runmods.ts` | Oath and modifiers |
| `pixel_knight_neon_coach_v1` | `KEY` | `src/coach.ts` | Hint step |
| `pixel-knight-neon-codex-v1` | `SAVE_KEY` | `src/storyflow.ts` | Lore, kills, areas, achievements, difficulty, cycle |
| `pixel-knight-neon-extra-v1` | `EXTRA_KEY` | `src/extrasave.ts` | Wallet, side quests, cleared arenas, items |
| `pixel-knight-neon-settings-v1` | `SETTINGS_KEY` | `src/game.ts` | `Settings` (volumes, keyboard binds, palette, text size) |
| `pixel-knight-neon-map-fog-v1` | `FOG_KEY` | `src/game.ts` | `FogGrid.serialize()` |
| `pixel-knight-neon-map-markers-v1` | `MARKER_KEY` | `src/game.ts` | `MarkerSet.parse` |

`createGame` writes the codex with `saveCodex` → `serialize`, and the extra save with `saveExtra` → `serializeExtra`. `AutoSave.mark` (`src/qol.ts`) is what the save badge listens to.

## Rendering pipeline

`createGame` builds `WebGPURenderer` (`antialias: false`, `forceWebGL` when `?gl=1`). After `init()`, `backend.isWebGPUBackend` chooses the label `WebGPU` or `WebGL2`. Shadow map type is `PCFShadowMap`. Tone mapping is `ACESFilmicToneMapping`.

The scene has a hemisphere light, a shadow-casting directional "sun", a hero fill light, and fog retinted in `enterArea` from the room and the area's `fogNear` / `fogFar` / `fill`.

Sprites are `SpriteRig` meshes from `createBillboard` (`src/billboard.ts`) using textures from `loadBank` (`src/assets.ts`). Normal maps are derived in that loader, not shipped. `spawnFoe` picks `bank.beetle`, `bank.skeleton`, `bank.wisp`, or `bank.golem`.

Floors, water, lava, and god rays come from `buildRoom` (`src/rooms.ts`) and `src/materials.ts` (`tiledStandard`, `createWaterMaterial`, `createLavaMaterial`, `createGodRayShaft`). Props are `buildPropLayer` (`src/propkit.ts`) placed by `scatter` (`src/scatter.ts`). Room extent is `roomExtent` (`src/roomsize.ts`).

`ParticleSystem` (`src/particles.ts`) runs `renderer.compute()` on WebGPU and an instanced fallback on WebGL2. `createPost` (`src/post.ts`) builds a `RenderPipeline`: bloom, a tilt-shift depth of field, `lut3D`, `pixelationPass`, and CRT nodes. Quality `ultra` adds half-resolution GTAO via `ao` from `GTAONode.js`. `frame` presents with `post.pipeline.render()`, not `renderer.render`.

## Input

`Input` (`src/input.ts`) listens to keyboard, mouse, the HTML5 gamepad, and the touch stick (`setStick`, `touchAction`). `edges()` returns a `Buttons` snapshot. `wish()` is the move vector. `radial` and `pulseRumble` live in `src/pad.ts`.

Keyboard binds that the settings UI edits are `Settings.binds` (`src/settings.ts`), applied by `applySettingsLive` → `input.setBinds`. Gamepad binds edited through `armRebind` are `Binds` in `src/pad.ts`. `setBinds` accepts either shape. The two lists are not the same length. The how-to for a new binding names both.

`qol.ts` `glyphFor` / `detectScheme` and `pad.ts` `actionGlyph` choose the on-screen prompt. `Settings.glyphs` can force keyboard, Xbox, or PlayStation.

## Module map

Arrow in the diagram means "imports". A module with no incoming edge is only reached from `src/game.ts` or `src/main.ts`, or it is imported by a module drawn above it.

```mermaid
flowchart TD
  subgraph entry
    m_main["main.ts"]
  end
  subgraph loop
    m_game["game.ts"]
    m_hud["hud.ts"]
    m_input["input.ts"]
    m_pad["pad.ts"]
  end
  subgraph world
    m_rooms["rooms.ts"]
    m_region["region.ts"]
    m_areadress["areadress.ts"]
    m_propkit["propkit.ts"]
    m_scatter["scatter.ts"]
    m_roomsize["roomsize.ts"]
    m_materials["materials.ts"]
  end
  subgraph actors
    m_player["player.ts"]
    m_enemy["enemy.ts"]
    m_projectiles["projectiles.ts"]
    m_collision["collision.ts"]
    m_bestiary["bestiary.ts"]
    m_foemodels["foemodels.ts"]
    m_vfx["vfx.ts"]
    m_billboard["billboard.ts"]
    m_tune["tune.ts"]
  end
  subgraph rules
    m_quest["quest.ts"]
    m_relics["relics.ts"]
    m_meta["meta.ts"]
    m_gear["gear.ts"]
    m_pacing["pacing.ts"]
    m_runmods["runmods.ts"]
    m_rng["rng.ts"]
    m_shop["shop.ts"]
    m_sidequests["sidequests.ts"]
    m_setpieces["setpieces.ts"]
    m_extrasave["extrasave.ts"]
    m_storyflow["storyflow.ts"]
    m_achievements["achievements.ts"]
    m_codex["codex.ts"]
    m_story["story.ts"]
    m_coach["coach.ts"]
  end
  subgraph render
    m_post["post.ts"]
    m_particles["particles.ts"]
    m_assets["assets.ts"]
  end
  subgraph audio
    m_audio["audio.ts"]
    m_sound_cues["sound/cues.ts"]
    m_sound_mix["sound/mix.ts"]
    m_sound_score["sound/score.ts"]
  end
  subgraph ui
    m_dialogue["dialogue.ts"]
    m_journal["journal.ts"]
    m_endscreens["endscreens.ts"]
    m_settings["settings.ts"]
    m_settingsui["settingsui.ts"]
    m_shopui["shopui.ts"]
    m_minimap["minimap.ts"]
    m_mapfog["mapfog.ts"]
    m_qol["qol.ts"]
    m_qolui["qolui.ts"]
    m_travel["travel.ts"]
  end
  m_areadress --> m_scatter
  m_audio --> m_sound_mix
  m_audio --> m_sound_score
  m_billboard --> m_assets
  m_codex --> m_region
  m_dialogue --> m_story
  m_endscreens --> m_achievements
  m_endscreens --> m_qol
  m_endscreens --> m_qolui
  m_enemy --> m_collision
  m_enemy --> m_billboard
  m_enemy --> m_bestiary
  m_enemy --> m_foemodels
  m_enemy --> m_vfx
  m_extrasave --> m_shop
  m_extrasave --> m_sidequests
  m_extrasave --> m_setpieces
  m_game --> m_assets
  m_game --> m_audio
  m_game --> m_sound_cues
  m_game --> m_billboard
  m_game --> m_gear
  m_game --> m_collision
  m_game --> m_enemy
  m_game --> m_hud
  m_game --> m_input
  m_game --> m_coach
  m_game --> m_meta
  m_game --> m_particles
  m_game --> m_player
  m_game --> m_post
  m_game --> m_projectiles
  m_game --> m_relics
  m_game --> m_rng
  m_game --> m_runmods
  m_game --> m_rooms
  m_game --> m_tune
  m_game --> m_region
  m_game --> m_pad
  m_game --> m_quest
  m_game --> m_vfx
  m_game --> m_story
  m_game --> m_dialogue
  m_game --> m_codex
  m_game --> m_journal
  m_game --> m_pacing
  m_game --> m_achievements
  m_game --> m_endscreens
  m_game --> m_storyflow
  m_game --> m_bestiary
  m_game --> m_roomsize
  m_game --> m_shop
  m_game --> m_shopui
  m_game --> m_sidequests
  m_game --> m_setpieces
  m_game --> m_extrasave
  m_game --> m_settings
  m_game --> m_settingsui
  m_game --> m_mapfog
  m_game --> m_travel
  m_game --> m_minimap
  m_game --> m_qol
  m_game --> m_qolui
  m_hud --> m_assets
  m_hud --> m_meta
  m_hud --> m_particles
  m_hud --> m_pacing
  m_hud --> m_post
  m_hud --> m_story
  m_hud --> m_relics
  m_hud --> m_runmods
  m_hud --> m_region
  m_hud --> m_pad
  m_hud --> m_input
  m_hud --> m_tune
  m_input --> m_pad
  m_input --> m_qol
  m_journal --> m_region
  m_journal --> m_codex
  m_main --> m_game
  m_main --> m_hud
  m_main --> m_rng
  m_materials --> m_assets
  m_meta --> m_gear
  m_meta --> m_particles
  m_minimap --> m_mapfog
  m_player --> m_collision
  m_player --> m_billboard
  m_player --> m_relics
  m_player --> m_tune
  m_post --> m_particles
  m_projectiles --> m_collision
  m_propkit --> m_scatter
  m_qolui --> m_qol
  m_quest --> m_region
  m_region --> m_rooms
  m_relics --> m_meta
  m_relics --> m_rng
  m_rooms --> m_areadress
  m_rooms --> m_assets
  m_rooms --> m_billboard
  m_rooms --> m_collision
  m_rooms --> m_enemy
  m_rooms --> m_foemodels
  m_rooms --> m_materials
  m_rooms --> m_particles
  m_rooms --> m_pacing
  m_rooms --> m_propkit
  m_rooms --> m_region
  m_rooms --> m_rng
  m_rooms --> m_roomsize
  m_rooms --> m_scatter
  m_rooms --> m_vfx
  m_runmods --> m_rng
  m_settingsui --> m_settings
  m_shopui --> m_shop
```

`src/region.ts` and `src/rooms.ts` import each other. The region side is `import type` of `RoomKind`, so Node's stripper erases it and the tests can load `src/region.ts`. The rooms side value-imports `AREAS`. Details are in the coupling list.

### Codemap

| Module | Purpose | Key exports | Imported by |
|---|---|---|---|
| `src/main.ts` | Boot | none (calls `createGame`, `bindHud`) | entry |
| `src/game.ts` | Loop, wiring, saves | `createGame`, `Game` | `src/main.ts` |
| `src/hud.ts` | DOM HUD | `bindHud`, `Hud`, `QuestView` | `src/main.ts`, `src/game.ts` |
| `src/input.ts` | Keyboard, mouse, pad, touch | `Input`, `Buttons`, `TouchAction` | `src/game.ts`, `src/hud.ts` |
| `src/pad.ts` | Gamepad bind store and glyphs | `loadBinds`, `saveBinds`, `defaultBinds`, `actionGlyph`, `pulseRumble` | `src/game.ts`, `src/hud.ts`, `src/input.ts` |
| `src/player.ts` | Knight locomotion and swings | `createPlayer`, `updatePlayer`, `hurtPlayer`, `coneHit` | `src/game.ts` |
| `src/enemy.ts` | Foe state machine | `createEnemy`, `updateEnemy`, `strikeEnemy`, `wakeBoss`, `EnemyKind` | `src/game.ts`, `src/rooms.ts` |
| `src/projectiles.ts` | Javelin and bolts | `ProjectileManager` | `src/game.ts` |
| `src/collision.ts` | Circles and AABBs | `hitsAny`, `moveCircle`, `lineClear`, `AABB` | `src/player.ts`, `src/enemy.ts`, `src/projectiles.ts`, `src/rooms.ts`, `src/game.ts` |
| `src/bestiary.ts` | Foe stats and counter text | `BESTIARY`, `foeSpec` | `src/enemy.ts`, `src/game.ts` |
| `src/foemodels.ts` | Extra meshes on new foes | `attachFoeModel` | `src/enemy.ts`, `src/rooms.ts` |
| `src/vfx.ts` | Flipbooks and telegraph meshes | `createLane`, `createDangerDisc`, `createRing`, `spawn` | `src/enemy.ts`, `src/rooms.ts`, `src/game.ts` |
| `src/billboard.ts` | Lit sprite rigs | `createBillboard`, `facingPose`, `decayFlash` | `src/player.ts`, `src/enemy.ts`, `src/rooms.ts`, `src/game.ts` |
| `src/tune.ts` | Feel and weapon numbers | `TUNE`, `WEAPONS` | `src/player.ts`, `src/hud.ts`, `src/game.ts` |
| `src/rooms.ts` | Build a room and spawn foes | `buildRoom`, `spawnFoe`, `makeBlueprint`, `disposeRoom`, `RoomKind` | `src/game.ts`, `src/region.ts` (type only) |
| `src/region.ts` | Lock-and-key graph | `AREAS`, `linkPassable`, `auditReachability`, `areaById`, `mapCells` | `src/rooms.ts`, `src/quest.ts`, `src/game.ts`, `src/hud.ts`, `src/journal.ts`, `src/codex.ts` |
| `src/areadress.ts` | Per-area palette, props, Gale squads | `AREA_DRESS`, `AREA_KITS`, `AREA_SQUADS` | `src/rooms.ts` |
| `src/propkit.ts` | Instanced prop meshes | `buildPropLayer` | `src/rooms.ts` |
| `src/scatter.ts` | Seeded prop placement | `scatter`, `KITS`, `kitFor` | `src/propkit.ts`, `src/areadress.ts`, `src/rooms.ts` |
| `src/roomsize.ts` | Half-extents from size and kind | `roomExtent` | `src/rooms.ts`, `src/game.ts` |
| `src/materials.ts` | TSL water, lava, god rays | `createWaterMaterial`, `createLavaMaterial`, `createGodRayShaft` | `src/rooms.ts` |
| `src/quest.ts` | Main quest and waypoints | `QUESTS`, `questIndex`, `nextExit`, `reachable`, `auditQuests` | `src/game.ts` |
| `src/relics.ts` | Relic cards and `BuildStats` | `RELICS`, `rollRelicOffers`, `computeBuildStats`, `hasSynergy` | `src/player.ts`, `src/hud.ts`, `src/game.ts` |
| `src/meta.ts` | Sanctuary purse and options | `loadMeta`, `saveMeta`, `buyUpgrade`, `META_UPGRADES`, `recordRunResult` | `src/relics.ts`, `src/hud.ts`, `src/game.ts` |
| `src/gear.ts` | Gale Dash and Heart Locket | `GEAR_PLACEMENTS`, `grantGear`, `hasGear` | `src/meta.ts`, `src/game.ts` |
| `src/pacing.ts` | Intensity, difficulty, NG+ | `INTENSITY`, `DIFFICULTIES`, `ngPlus`, `foeBudget`, `REST_AREAS` | `src/rooms.ts`, `src/hud.ts`, `src/game.ts` |
| `src/runmods.ts` | Oaths, modifiers, Moonwell, letter | `OATHS`, `MODIFIERS`, `rollPact`, `letterGrade`, `loadSetup` | `src/hud.ts`, `src/game.ts` |
| `src/rng.ts` | Mulberry32 and daily seed | `SeededRng`, `getDailySeed`, `makeRandomSeed` | `src/relics.ts`, `src/rooms.ts`, `src/runmods.ts`, `src/main.ts`, `src/game.ts` |
| `src/shop.ts` | Mira's stock and wallet | `STOCK`, `MERCHANT`, `buy`, `priceFor` | `src/shopui.ts`, `src/extrasave.ts`, `src/game.ts` |
| `src/shopui.ts` | Shop panel DOM | `ShopPanel` | `src/game.ts` |
| `src/sidequests.ts` | Optional quests | `SIDE_QUESTS`, `accept`, `onEvent`, `turnIn`, `sideStatus` | `src/extrasave.ts`, `src/game.ts` |
| `src/setpieces.ts` | Arena waves | `SET_PIECES`, `ArenaRun` | `src/extrasave.ts`, `src/game.ts` |
| `src/extrasave.ts` | Shop/quest/arena save | `EXTRA_KEY`, `parseExtra`, `serializeExtra`, `effectPlan` | `src/game.ts` |
| `src/storyflow.ts` | Codex save | `SAVE_KEY`, `parseSave`, `serialize`, `addLore`, `questBeats` | `src/game.ts` |
| `src/achievements.ts` | Run achievements and rank | `ACHIEVEMENTS`, `evaluate`, `rank`, `emptyStats` | `src/endscreens.ts`, `src/game.ts` |
| `src/codex.ts` | Lore pages and bestiary notes | `LORE`, `JOURNAL`, `journalTier`, `completion` | `src/journal.ts`, `src/game.ts` |
| `src/story.ts` | Lines, area cards, barks | `SPEAKERS`, `SCRIPTS`, `AREA_CARDS`, `BarkScheduler` | `src/dialogue.ts`, `src/hud.ts`, `src/game.ts` |
| `src/coach.ts` | One-line hints | `loadCoach`, `advanceCoach`, `coachText` | `src/game.ts` |
| `src/post.ts` | Post pipeline | `createPost`, `Grade` | `src/hud.ts` (type), `src/game.ts` |
| `src/particles.ts` | Compute or instanced particles | `ParticleSystem`, `QualityTier` | `src/post.ts`, `src/rooms.ts`, `src/meta.ts` (type), `src/hud.ts` (type), `src/game.ts` |
| `src/assets.ts` | `pxUrl` and texture bank | `pxUrl`, `loadBank` | `src/billboard.ts`, `src/materials.ts`, `src/hud.ts`, `src/rooms.ts`, `src/game.ts` |
| `src/audio.ts` | Web Audio music and cues | `AudioBus` | `src/game.ts` |
| `src/sound/cues.ts` | Combat intensity 0–3 | `combatLevel` | `src/game.ts` |
| `src/sound/mix.ts` | Layer gains and ducking | `layerGains`, `IntensityTracker`, `duckGain` | `src/audio.ts` |
| `src/sound/score.ts` | Area themes | `THEMES`, `themeFor`, `barEvents` | `src/audio.ts` |
| `src/dialogue.ts` | Portrait panel and barks | `DialoguePanel`, `showAreaCard`, `showBark` | `src/game.ts` |
| `src/journal.ts` | Codex panel | `JournalPanel`, `showPickup` | `src/game.ts` |
| `src/endscreens.ts` | Intro, ending, credits, results | `showIntro`, `showEnding`, `showCredits`, `showStats`, `showAchievementToast` | `src/game.ts` |
| `src/settings.ts` | Settings model and keyboard binds | `defaultSettings`, `parseSettings`, `rebind`, `ACTIONS`, `PALETTES` | `src/settingsui.ts`, `src/game.ts` |
| `src/settingsui.ts` | Four-tab settings dialog | `SettingsMenu` | `src/game.ts` |
| `src/minimap.ts` | Minimap and full-map widget | `Minimap` | `src/game.ts` |
| `src/mapfog.ts` | Fog grid and pins | `FogGrid`, `MarkerSet`, `layoutMap` | `src/minimap.ts`, `src/game.ts` |
| `src/qol.ts` | Damage numbers, autosave, hold-skip, glyphs | `DamageNumbers`, `AutoSave`, `HoldSkip`, `glyphFor` | `src/qolui.ts`, `src/input.ts`, `src/endscreens.ts`, `src/game.ts` |
| `src/qolui.ts` | DOM for those QOL widgets | `DamageLayer`, `SaveIndicator`, `HoldRing` | `src/endscreens.ts`, `src/game.ts` |
| `src/travel.ts` | Shrine fast travel | `TRAVEL_NODES`, `canTravel`, `unlockedNodes` | `src/game.ts` |

Tests under `tests/` import the pure modules with `node --experimental-strip-types`. They do not import `src/game.ts` as a module. A few read it as text. The list is in [CONTRIBUTING.md](./CONTRIBUTING.md).

## Invariants

- The seed does not roll gates. `auditReachability()` is empty or the title shows the problems.
- `phase`, `climb`, and `grapple` are each granted by one area, in that quest order.
- One area has `boss: true`.
- Pure content modules do not value-import `three`. `src/shop.ts`, `src/sidequests.ts`, `src/setpieces.ts`, `src/pacing.ts`, `src/bestiary.ts`, and `src/storyflow.ts` have no imports at all.
- Save parsers drop unknown ids instead of throwing.
- `pxUrl` is the only prefix for files in `public/px/`.

## Coupling hotspots

These are the places where three.js types and game rules share a file. A later pass that wants a modular core, or a Godot or Unity port, would cut here and leave the pure tables (`AREAS`, `QUESTS`, `BESTIARY`, `RELICS`, `STOCK`, `SIDE_QUESTS`, `SET_PIECES`, `LORE`, `TUNE`, `DIFFICULTIES`) on the far side of the cut. This list does not choose an engine.

1. **`src/game.ts` `createGame`.** The highest-cost seam. One closure owns `WebGPURenderer`, `Scene`, `PerspectiveCamera`, the sun and fog, `sim`, `damageEnemy`, `applyPlayerHurt`, `castRiposte`, `castGrapple`, `enterArea`, `loadRoom`, the save writes, and `post.pipeline.render`. Rules such as Phase Step damage and shop effects are not callable without the renderer. Port the closures that only take numbers (`gainShards`, `rulesFor`, `foeScale`) after they sit in a module that does not import `three/webgpu`.

2. **`src/rooms.ts` `buildRoom` and `spawnFoe`.** Floor meshes, lava, lights, landmarks, and which foes exist are one function. `spawnFoe` takes a `Scene` and a `Bank`, builds a `SpriteRig`, and calls `createEnemy`. Encounter design cannot load in `node:test` because of that signature. The data that *can* move first is `AreaDef.squad` and `AREA_SQUADS`.

3. **`src/enemy.ts` `Enemy`, `updateEnemy`, `strikeEnemy`.** The AI state (`state`, `teleKind`, `poise`, `hp`) and the rendered objects (`rig`, `lane`, `disc`, `model`) are one struct. `updateEnemy` writes `lane.mesh.visible` and `disc.mesh.visible` in the same function that chooses the next attack. A port would keep the state machine and treat the telegraph as a description (`teleKind`, durations) rather than a `Mesh`.

4. **`src/player.ts` `Player` and `updatePlayer`.** Movement, the swing buffer, and `SpriteRig` are one object. `coneHit` is already pure geometry and is the piece that can leave first. `updatePlayer` cannot.

5. **`src/vfx.ts` telegraphs.** `createLane`, `createDangerDisc`, and `createRing` return meshes that `strike` tests also treat as the hurt shape. Gameplay hit volumes and drawables are the same allocation. `src/projectiles.ts` `ProjectileManager` is the same pattern for the javelin: stepping the shot moves a mesh.

6. **`src/region.ts` ↔ `src/rooms.ts`.** The graph type-imports `RoomKind` from the mesh builder, and the mesh builder value-imports `AREAS`. It is a cycle in the source graph even though the test runner only sees one direction. Moving `RoomKind` into a module that imports neither `three` nor `AREAS` breaks the cycle without changing play.

7. **`src/assets.ts` `pxUrl`.** The URL helper sits in the module that imports `CanvasTexture` from `three/webgpu`. `bindHud` in `src/hud.ts` imports `pxUrl`, so the DOM HUD loads the renderer module. Splitting `pxUrl` out is a small cut. Do not replace it with a root-absolute `/px/` path. See [adr/0005-subpath-safe-assets.md](./adr/0005-subpath-safe-assets.md).

8. **Type leaks into saves and HUD.** `src/meta.ts` type-imports `QualityTier` from `src/particles.ts`. `src/hud.ts` type-imports `Grade` from `src/post.ts` and `QualityTier` from `src/particles.ts`. The save model and the DOM name renderer enums. Duplicating those two string unions into a types module removes the edge. They are type-only today, which is why `npm test` still loads `src/meta.ts`.

Modules that already sit on the engine-free side of the line, and that a port can take as data: `src/quest.ts`, `src/shop.ts`, `src/sidequests.ts`, `src/setpieces.ts`, `src/extrasave.ts`, `src/storyflow.ts`, `src/achievements.ts`, `src/pacing.ts`, `src/bestiary.ts`, `src/relics.ts`, `src/tune.ts`, `src/rng.ts`, `src/collision.ts`, `src/settings.ts`, `src/mapfog.ts`, `src/travel.ts`, `src/story.ts`, `src/gear.ts`, `src/coach.ts`, `src/sound/cues.ts`, `src/sound/mix.ts`, `src/sound/score.ts`. `src/audio.ts` is Web Audio, so it moves with the platform, not with the tables. `src/region.ts` joins that list once `RoomKind` no longer comes from `src/rooms.ts`.
