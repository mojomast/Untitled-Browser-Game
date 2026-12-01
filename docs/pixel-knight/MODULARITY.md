# Pixel Knight Neon: modularity plan and porting guide

This page sets out how the Pixel Knight Neon code is split into layers, the rules that keep the layers apart, the order we refactor in, and how the game would move to Godot or Unity. The rules are enforced by `npm run check:boundaries`, which is also part of `npm test` (`tests/pk-boundaries.test.mjs`).

For where each feature lives today, see [ARCHITECTURE.md](ARCHITECTURE.md). For step-by-step recipes, see [HOWTO.md](HOWTO.md).

## 1. What good looks like (research summary)

Engine-neutral game codebases have a lot in common, and the patterns below are the ones we adopt.

1. **A headless simulation core.** Rules, state and content are plain TypeScript with no renderer, DOM, audio or engine imports. They run in Node with no browser, which is also how our tests already run. A view consumes the core's state and events; it is never the only source of truth. Example projects that use this split include DiceForge (a TS core with Godot and Unity adapters that are held to the same test vectors), gamecore, and the Gamewright split between a TS core and a Godot player.
2. **Ports and adapters (hexagonal architecture).** The core defines small interfaces ("ports") for what it needs from the outside: storage, clock, randomness, input, audio cues and the view. Adapters implement them for one platform (three.js, the DOM, Web Audio, `localStorage`). Moving to a new engine means writing new adapters, not new rules. Add a port when a second implementation needs it (for example, the in-memory store used by tests), not in advance.
3. **Data-driven content with stable string ids.** Areas, quests, enemies, shop stock, side quests and set pieces are plain data with ids like `gale-aerie`, cross-checked by a validator. Data that is JSON-serialisable can be exported once and loaded by any engine: Godot reads JSON into typed `Resource`s, and Unity reads it into `ScriptableObject`s through a DTO. Content ids are domain ids, never engine paths.
4. **Deterministic, seeded simulation.** Randomness comes from an injected seeded RNG (`src/rng.ts`), and time comes from the frame `dt`, never the wall clock. That makes runs replayable and lets a port be checked against the TS version. A fixed-step accumulator ("Fix Your Timestep") is the end state; it is a later slice because switching changes game feel and needs a playtest.
5. **ECS-lite, not a full ECS.** This game has dozens of entities, not tens of thousands. Plain typed records (`Enemy`, `Player`) plus systems as functions (`updateEnemy(e, dt, ...)`) give most of the benefit and map one-to-one onto Godot nodes with scripts or Unity MonoBehaviours. A full ECS library would add a dependency and make porting harder, not easier.
6. **Events out, commands in.** The core reports what happened as plain event records (an enemy died, a quest step completed, a shard was earned), and the shell turns them into sound, particles and UI. Input arrives as abstract actions (`attack`, `dodge`), never key codes. Both map onto Godot signals and Unity C# events.
7. **Enforce the boundaries mechanically.** Layer rules written only in prose decay. A check that fails the build on a forbidden import (like dependency-cruiser or ESLint boundaries, here a small dependency-free script) keeps them true, and a ratchet list lets old violations be paid down without blocking new work.

## 2. Target layers

Paths in *italics* don't exist yet; the slice that creates them is in section 4. When a slice lands, its paths go back into code formatting so `docs/pixel-knight/check-links.mjs` checks them.

| Layer | Folder | What it holds | May import |
| --- | --- | --- | --- |
| `content` | `src/content/` | Plain data tables: areas, quests, foes, stock, side quests, set pieces, story lines. JSON-serialisable, no functions. | `content`, plus `import type` from `core` |
| `core` | `src/core/` and the pure root modules | Rules and state: combat maths, ability gates, quest and side-quest state, economy, map fog, settings model, save serialisation, RNG, projectile flight. | `core`, `content`, plus `import type` from `ports` |
| `ports` | `src/ports/` | Interfaces the core needs from the platform: `KeyValueStore`, clock, audio cues, input actions, view. Types only, plus tiny in-memory test doubles. | `ports`, `core`, `content` |
| `render` | *src/adapters/three/* and the three.js root modules | three.js scene, sprites, materials, particles, post-processing. | `render`, `ports`, `core`, `content` |
| `platform` | `src/adapters/` (other) and `input.ts`, `pad.ts`, `audio.ts` | Keyboard, gamepad, touch, Web Audio, `localStorage`. | `platform`, `ports`, `core`, `content` |
| `ui` | `src/adapters/dom/` and the DOM root modules | HUD, dialogue, journal, menus, minimap, shop and end screens. | `ui`, `ports`, `core`, `content` |
| `mixed` | `player.ts`, `enemy.ts`, `projectiles.ts`, `rooms.ts` | Entities whose simulation is still fused with their three.js view. Each is due to be split into a core system plus a view. No new files may join this layer. | `mixed`, `render`, `ports`, `core`, `content` |
| `app` | `game.ts`, `main.ts` | The composition root: builds the adapters, wires them to the core and runs the frame loop. | anything |

The `core`, `content` and `ports` layers are **pure**: they may not import `three`, may not use browser globals (`window`, `document`, `localStorage`, `navigator`, `performance`, `requestAnimationFrame`, `AudioContext`, `fetch`, `location`), and may not call `Math.random` (only `rng.ts` may, to make a seed).

Pure modules also have to run under `node --experimental-strip-types`, which our tests use. In practice that means: value imports use an explicit `.ts` extension, other imports are `import type`, and there are no enums, namespaces or parameter properties.

### Where the layer of a file comes from

`scripts/check-boundaries.mjs` holds the whole manifest:

- A file in `src/core/`, `src/content/`, `src/ports/`, *src/adapters/three/*, `src/adapters/dom/` or another `src/adapters/` folder gets its layer from the folder.
- Each older file in the `src/` root is listed in `LEGACY_LAYER`. We keep those files where they are because the approved wiring tests check that `game.ts` imports them by their current path (`from './shop'`). New code goes in the layer folders, and an old module may become a thin re-export of its new home.
- A new file that is in neither place fails the check as `UNCLASSIFIED`.

### The debt ratchet

As of the end of this pass the list is empty: every violation found by the first scan (10 of them) has been fixed.

`DEBT` in the same script lists the known violations, each tagged with the slice that removes it. The check fails on any violation that isn't listed, and it also fails when a listed one no longer happens (`STALE DEBT`). So the list can only shrink: whoever fixes a violation deletes its line in the same change.

## 3. Dependency rules in practice

- **Adding a rule or a number** (damage, a cost, a cooldown, a gate): put it in `core`, export a pure function, and test it in Node. `game.ts` calls it.
- **Adding content** (an area, a foe, a shop item, a quest step): add a data row in `content`, then run the content validator test. Code should not need to change unless the content needs a new kind of behaviour.
- **Adding something you see or hear**: put it in `render`, `ui` or `platform`, and drive it from core state or events. Don't put rules in a view.
- **Touching the browser**: only adapters and `app` may. If core code needs storage, time or input, it takes a port as a parameter.
- **Types shared across layers** live in the lowest layer that needs them (`src/core/types.ts` or the `content` schema), not in a three.js or DOM module.

## 4. Migration plan (small, behaviour-preserving slices)

Every slice keeps gameplay the same. Each comes with an approved test that fails before and passes after, the existing tests stay green and are never weakened, and the coordinator runs strict `tsc`, the full test suite, a build at the Pages base path, a headless smoke test and the end-to-end playthrough before it ships.

| Slice | What moves | Debt removed | Status |
| --- | --- | --- | --- |
| S0 | Boundary check, layer manifest and this plan | n/a (baseline: 55 files, 10 known violations) | Done |
| S1 | Shared types (`RoomKind`, `QualityTier`, `Grade`, `TouchAction`, input actions) move to `src/core/types.ts` and `src/core/actions.ts`; old modules re-export them | type-only imports from `region`, `meta`, `hud` into render and platform modules | Done |
| S2 | Content kit: `src/core/contentcheck.ts` validates every cross-reference (quest targets, links, foes, stock, side-quest givers, set-piece areas), and `scripts/export-content.mjs` writes all content as one engine-neutral JSON file with a schema version | n/a (new capability) | Done |
| S3 | Storage port: `src/ports/storage.ts` (`KeyValueStore`), `src/adapters/storage-local.ts`, an in-memory store; `meta`, `runmods`, `coach`, `pad` and `game.ts` stop calling `localStorage` directly | `meta`/`runmods` use `localStorage` | Done |
| S4 | Content tables move to `src/content/` (areas, quests, bestiary, relics, shop stock, side quests, set pieces, story, lore, tuning, difficulties); old modules re-export them | n/a (content becomes one folder) | Done |
| S5 | Clock: enemy strafing uses simulation time (`Enemy.aliveT`), not `performance.now()` | `enemy.ts` uses `performance` | Done |
| S6 | HUD icon URLs come from a ui-side helper, not the three.js asset module | `hud.ts -> assets.ts` | Done |
| S7 | Audio and input ports: `src/ports/audio.ts` (the cue methods `game.ts` calls) and `src/ports/input.ts` (actions and edges), with null implementations for headless runs | n/a | Done |
| S8 | Split `mixed` entities: player movement and enemy AI become core systems over plain records; three.js views subscribe. S8a (projectiles) is done: `src/core/projectilesim.ts` owns flight, expiry, walls and deflection, and `projectiles.ts` only draws | shrinks `mixed` | S8a done, rest later |
| S9 | Carve `game.ts` into systems (combat resolution, quest and pickup flow, room transitions, save) behind small interfaces | n/a | Later |
| S10 | Fixed-step simulation (accumulator with render interpolation), after a playtest confirms the feel | n/a | Later |

The coupling hotspots listed in [ARCHITECTURE.md](ARCHITECTURE.md#coupling-hotspots) map onto these slices: the `createGame` closure is S9; `buildRoom`/`spawnFoe`, `Enemy`/`updateEnemy`, `Player`/`SpriteRig` and the vfx and projectile hit volumes are S8; the `region.ts` to `rooms.ts` cycle and the `QualityTier`/`Grade` leaks are S1; `pxUrl` beside `three/webgpu` is S6. `LORE`, `TUNE` and `DIFFICULTIES` moved with S4 too.

Slices that touch different files run in parallel. Slices that share a file run in order. S1 goes first because S3, S4 and S6 build on the shared types.

## 5. Porting guide: Godot 4 and Unity

The point of the layers is that a port rewrites the adapters and the composition root, and translates the core, while keeping the content and the tests' expectations.

### What carries over as-is

- **Content.** Run `node scripts/export-content.mjs out.json` (from slice S2). Every area, link, quest step, foe, shop item, side quest and set piece is in that file, keyed by stable string ids, with a `schemaVersion`.
  - **Godot:** parse with `JSON.parse_string`, validate the fields, then build typed `Resource`s (`AreaDefinition`, `FoeDefinition`) or plain dictionaries. Keep the string ids; never store `res://` paths in the content.
  - **Unity:** deserialize into `[Serializable]` DTO classes with `JsonUtility` or Newtonsoft, then create `ScriptableObject` assets in an editor import script.
- **Tuning numbers** (`tune.ts`, foe stats, costs) are content too and travel the same way.
- **Test expectations.** The Node tests for the core describe the rules as input-output pairs. A port can replay the same cases (or exported test vectors) in GUT for Godot or the Unity Test Framework to prove the rules match.

### What gets translated

- **Core modules** become GDScript or C# classes with the same function names. They are plain functions over plain records, so the translation is mechanical. Union-string types (`'patrol' | 'chase'`) become enums. The seeded RNG must be ported bit-for-bit (it is a small integer PRNG) if replays or seeds need to match.
- **Systems as functions** (`updateEnemy(e, dt, ...)`) become `_physics_process(delta)` in a Godot script or `FixedUpdate()` in a Unity MonoBehaviour. Plain records become node properties or component fields.
- **Core events** become Godot signals or Unity C# events.

### What gets rewritten

| Web adapter | Godot 4 | Unity |
| --- | --- | --- |
| three.js scene, billboard sprites, materials, post (`render`) | `Node3D` scenes, `Sprite3D` or `AnimatedSprite3D`, `WorldEnvironment` | GameObjects, `SpriteRenderer` in 3D, URP Volume post-processing |
| DOM HUD, dialogue, menus (`ui`) | `Control` scenes and themes | UI Toolkit or uGUI |
| Keyboard, gamepad, touch (`input.ts`, `pad.ts`) | `InputMap` actions with the same names as `ACTIONS` | Input System actions with the same names |
| Web Audio (`audio.ts`) | `AudioStreamPlayer` and buses | `AudioSource` and an `AudioMixer` |
| `localStorage` (`KeyValueStore`) | `FileAccess` or `ConfigFile` under `user://` | `PlayerPrefs` or a JSON file in `Application.persistentDataPath` |
| Frame loop in `game.ts` (`app`) | The main scene script | A bootstrap MonoBehaviour |

### Suggested port order

1. Export the content and load it in the new engine.
2. Port the pure core modules and their tests.
3. Build the room renderer and the player with placeholder art.
4. Add enemies, combat and the quest flow.
5. Add the UI, audio and saves last. Save data is plain JSON, so old saves can be migrated.

## 6. Keeping this page true

- Run `npm run check:boundaries` before you push. `npm test` runs it too.
- When a slice lands, mark it done in the table above, delete its `DEBT` lines, and update the layer of any file that moved in [ARCHITECTURE.md](ARCHITECTURE.md).

### Sources

- Glenn Fiedler, "Fix Your Timestep!" (the accumulator loop and why fixed steps make a simulation reproducible).
- Alistair Cockburn, "Hexagonal Architecture" (ports and adapters).
- Robert Nystrom, *Game Programming Patterns*: Game Loop, Component, Event Queue, Data Locality.
- Godot docs, "Resources"; Unity docs, `ScriptableObject` and `JsonUtility`.
- DiceForge SDK `ARCHITECTURE.md` (a headless TS core, Godot and Unity adapters, shared conformance vectors).
