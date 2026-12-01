# Glossary

Words as the code uses them. File names are the place to search. This pilot does not lock [SPEC.md](../../SPEC.md).

**Area.** One node in `AREAS` (`src/region.ts`): an `AreaId` such as `courtyard` or `gale-aerie`, a grid cell (`col`, `row`), links, and a `RoomKind`. `AREA_COUNT` is `AREAS.length`. The achievement constant `AREA_TOTAL` in `src/achievements.ts` is a separate number and is not read from `AREAS`.

**Room kind.** `RoomKind` in `src/rooms.ts`: `courtyard`, `crypt`, `forge`, `puzzle`, `sanctuary`, `elite`, `boss`, or `well`. The kind picks the mesh template inside `buildRoom`. Several areas can share a kind. The area id picks the title, gates, and squad.

**Gate.** `Gate` on a `Link`: `open`, a verb (`phase`, `climb`, `grapple`), or `shortcut`. `linkPassable` in `src/region.ts` decides if the knight may use it.

**Phase, Phase Step.** Verb `'phase'`. Granted by the area whose `grant` is `phase` (the Flooded Cloister). A phase door opens once `verbs` contains `phase`. In `sim` (`src/game.ts`), a dodge that overlaps a foe deals damage when `verbs.has('phase')` or when Gale Dash is owned.

**Climb, Rook Climb.** Verb `'climb'`. Granted in the Ash Crypt. Opens climb doors, including the north door from the Magma Forge to the Lantern Rookery.

**Grapple, Hook.** Verb `'grapple'`. `verbName` returns `Hook`. Granted in the Lantern Rookery. `castGrapple` in `createGame` fires the hook. The settings label in `src/settingsui.ts` calls the dodge button "Dodge / Phase Step" and the grapple action is `grapple`.

**Shortcut.** A door with `gate: 'shortcut'` and a `shortcut` id. It stays shut until that id is in the run's `shortcuts` set. The far room's link uses `opens: true`; clearing that room is what adds the id. `belfry-drop` is one of these.

**Shrine.** `AreaDef.shrine`. `enterArea` drops a shrine pickup when the room is not the sanctuary kind. Shrines are also the checkpoints (`checkpoint` in `createGame`). Fast travel nodes are `TRAVEL_NODES` in `src/travel.ts`, a separate list that overlaps the shrine rooms.

**Secret.** `AreaDef.secret` is `'health'` or `'stamina'`. Picking it up increments `meta.healthShards` or `meta.staminaShards` (capped in `src/meta.ts`). These are not Ember Shards. `SECRET_TOTAL` in `src/achievements.ts` counts them for the "find all secrets" achievement.

**Ember Shards, run wallet, meta purse.** Two currencies share the word shard. `gainShards` in `createGame` adds to `extra.wallet.shards` (key `pixel-knight-neon-extra-v1`). `buy` in `src/shop.ts` spends that wallet. `finishRun` calls `recordRunResult`, which adds the leftover run shards onto `meta.shards` (`pixel_knight_neon_meta_v1`), then sets the wallet back to 0. `buyUpgrade` spends `meta.shards` on `META_UPGRADES`. Shards spent at Mira's shelf never reach the meta purse, because they were already subtracted.

**Relic.** A run pickup from `RELICS` / `RelicId` in `src/relics.ts`. `rollRelicOffers` draws three. `computeBuildStats` folds the owned ids plus meta upgrades and world gear into `BuildStats`. `hasSynergy` marks a card that shares a `RelicTag` with something already owned. There are thirteen definitions, including `mirror_sigil`.

**Trinket.** `ShopKind` `'trinket'` on a `ShopItem` in `src/shop.ts` (Chart of Halls, Lore Compass). `startRun` copies owned trinket ids from `extra.items` back into `wallet.bought`, so they survive the wallet reset. Consumables and boons do not.

**Boon (shop) and boon (Moonwell).** A shop boon is `kind: 'boon'` (damage, crit, max HP for the run). A Moonwell boon is a `BoonId` on a `WellPact` from `rollPact` in `src/runmods.ts` (`ember_sip`, `iron_lung`, `ghost_step`), paired with a `CurseId`.

**Oath.** `OathId` in `src/runmods.ts`: `unbound`, `glass`, `swarm`, `greed`. Stored in `pixel_knight_neon_setup_v1`. Glass Vow sets `rulesFor(...).ashWarden`, which makes the sanctum boss the Ash Warden variant. Swarm Pact sets `swarm` on `RoomRules`.

**Modifier.** Optional challenge from `MODIFIERS`: `thickShell`, `keenHunt`, `bloodPrice`. Also stored on the setup key.

**Build.** The derived `BuildStats` from relics, meta ranks, and gear. `syncBuild` in `createGame` recomputes it and then layers shop bonuses and the active curse.

**Gear, Gale Dash, Heart Locket.** World upgrades in `src/gear.ts`. `GearId` `'dash-strike'` (Gale Dash, placed in `gale-loft`) and `'charm-slot'` (Heart Locket, placed in `saltglass-cache`). `GEAR_PLACEMENTS` holds the coordinates. `grantGear` writes `meta.gear`. `computeBuildStats` turns them into `dashStrike` and extra HP / shields.

**Poise, BREAK.** `Enemy.poise` / `poiseMax`. Heavies and a riposte fill it (`strikeEnemy`). A full meter sets `broken` for a punish window. Not the same as the knight's focus meter.

**Riposte, focus.** The knight's meter (`riposteGauge` in `createGame`, filled by `gainFocus`, spent by `castRiposte`). The Riposte Drill meta upgrade is `focusDrill`. Mirror Sigil adds `riposteBonus` and `riposteRefund`.

**Hitstop.** `TUNE.hitstopLight` and its siblings in `src/tune.ts`. `frame` pauses `sim` while `hitstop` is above zero. Reduced motion skips it.

**Telegraph.** The wind-up before a foe's attack. `Enemy.teleKind` names the shape (`charge`, `slam`, `dive`, …). `updateEnemy` shows `enemy.lane` and `enemy.disc` from `src/vfx.ts`. `Difficulty.teleScale` in `src/pacing.ts` lengthens or shortens that wind-up.

**Combo.** In-run hit counter. `comboMult` uses `TUNE.comboDecay` and `TUNE.maxComboMult`. It feeds score, not the letter on the results card by itself.

**Grade (three different ones).**

- Picture style: `Grade` in `src/post.ts` (`hd2d`, `pixel`, `crt`, `clean`). `cycleGrade` / `setGrade`.
- Run letter from the combat recap: `letterGrade` in `src/runmods.ts` (`S` through `D`).
- Results-screen rank: `rank` in `src/achievements.ts` (`S`, `A`, `B`, `C`), used by the `s-rank` achievement.

**Quality.** `QualityTier` in `src/particles.ts`: `low`, `medium`, `high`, `ultra`. `createPost` turns `ultra` into the half-res GTAO pass. Stored as a preference, not as a run modifier.

**Seed, Daily Seed.** `SeededRng` in `src/rng.ts`. `getDailySeed` returns `DAILY-YYYY-MM-DD`. `startDaily` passes that into `startRun`. The seed rolls blueprints, relic offers, and the Moonwell pact. It does not roll doors.

**Codex.** `CodexSave` under `pixel-knight-neon-codex-v1` (`src/storyflow.ts`): lore ids, kill counts, visited areas, achievement ids, difficulty, NG+ cycle, intro seen, text speed, best time, finishes.

**Journal.** `JournalPanel` in `src/journal.ts`. Lore, bestiary, and stats. World pages are `LORE` in `src/codex.ts`. Bestiary notes are `JOURNAL`, three strings per foe, revealed by `journalTier` at 1, 4, and 10 kills (`JOURNAL_TIERS`).

**Bestiary.** `BESTIARY` / `foeSpec` in `src/bestiary.ts`. Stats and the counter line. The AI is not in this table. `updateEnemy` in `src/enemy.ts` branches on `EnemyKind`.

**Foe kind.** `EnemyKind` in `src/enemy.ts` (`beetle` through `harrier`, plus `boss`). `BossVariant` is only `sovereign` or `warden`, and only for `kind: 'boss'`.

**Boss, miniboss, Ash Warden, Sovereign, Seneschal, Harrier.** `sanctum` is the only area with `boss: true`. `buildRoom` spawns `kind: 'boss'` there. Glass Vow passes `variant: 'warden'` (Ash Warden, golem billboard). Otherwise the variant is `sovereign` (Sovereign Beetle). `miniboss: true` marks the Chain Seneschal rooms and the Gale Aerie. The Gale Harrier is `kind: 'harrier'`, an elite with a second phase inside `strikeEnemy`, not `kind: 'boss'`.

**Squad.** `AreaDef.squad` (`default`, `empty`, `seneschal`, `bulwark`, `lancer`, `chanter`) is read by `buildRoom`. `AREA_SQUADS` in `src/areadress.ts` replaces that spawn list for the Gale rooms that have an entry.

**Main quest.** `QUESTS` in `src/quest.ts`. `questIndex` is the first step whose `QuestDone` is not met (`verb`, `clear`, `enter`, or `boss`). `nextExit` is the first door of the shortest passable path.

**Side quest.** `SIDE_QUESTS` in `src/sidequests.ts`. Kinds: `slay`, `visit`, `collect`, `arena`. Status is `offered`, `active`, `ready`, `done` via `sideStatus`. `onEvent` only counts events after `accept`. `turnIn` pays the reward when status is `ready`.

**Arena, set piece.** `SET_PIECES` and `ArenaRun` in `src/setpieces.ts`. `update(dt, alive)` emits `intro`, `wave`, or `clear`. `updateArena` in `createGame` seals doors, spawns the wave, and grants `reward.shards` / `reward.item`. Leaving or dying resets the attempt.

**Merchant, shelf.** `MERCHANT` in `src/shop.ts`: Mira (`lamp_lighter`) in `sanctuary`. `STOCK` is the eight items. `ShopPanel` is the DOM. `priceFor` raises the price with repeat buys and NG+ cycle.

**NG+.** `save.cycle` on the codex. The results screen's `ngplus` choice increments it and calls `startRun`. `ngPlus` in `src/pacing.ts` scales foe HP and damage, adds an elite chance, and sets `remix`.

**Difficulty.** `DifficultyId`: `story`, `normal`, `hard`. `DIFFICULTIES` changes foe HP, foe damage, telegraph scale, and heal. `foeBudget` adds extra fodder on harder modes. Rest areas stay at zero. `rulesFor` turns the budget delta into `RoomRules.extraFoes`.

**Pacing.** `INTENSITY` (0 to 1 per area id), `REST_AREAS`, and `REWARDS` in `src/pacing.ts`. `themeFor` in `src/sound/score.ts` picks music. `combatLevel` in `src/sound/cues.ts` picks the arrangement layer (0–3).

**Fog, marker, minimap.** `FogGrid` and `MarkerSet` in `src/mapfog.ts`, saved under the fog and marker keys. `Minimap` in `src/minimap.ts` draws them. `layoutMap` keeps the full map off the HUD rectangles.

**Fast travel.** `canTravel` in `src/travel.ts`. A node unlocks after its area is visited. `travelTo` in `createGame` calls `enterArea`. Travel is refused in combat (`TravelReason` `'combat'`).

**Settings.** `Settings` in `src/settings.ts`, key `pixel-knight-neon-settings-v1`. Tabs in `SettingsMenu`: Audio, Controls, Display, Accessibility. `applySettingsLive` pushes volume, binds, palette CSS variables, and damage-number visibility.

**Action (two lists).** `ACTIONS` in `src/settings.ts` is the keyboard rebind list (attack through pause). `Action` in `src/pad.ts` is the shorter gamepad list (`attack` through `confirm`, no `journal`). Both flow into `Input.setBinds`.

**Codex save vs extra save vs meta.** Codex is story progress. Extra is shop, side quests, arenas, items. Meta is the Sanctuary purse and permanent upgrades. See [adr/0002-separate-save-keys.md](./adr/0002-separate-save-keys.md).

**HD-2D.** The picture treatment: nearest-filter pixel sprites on lit billboards (`createBillboard`), torch lights, god rays (`createGodRayShaft`), and the post stack in `createPost` (bloom, tilt-shift depth of field, 3D LUT, optional GTAO, pixelation, CRT).

**Billboard.** `SpriteRig` from `createBillboard` in `src/billboard.ts`. Player, foes, and many props are camera-facing meshes with a derived normal map from `loadBank`.

**Backend.** `'WebGPU'` or `'WebGL2'`, logged by `createGame` as `[pixel-knight-neon] renderer=...`. See [adr/0001-webgpu-webgl2-fallback.md](./adr/0001-webgpu-webgl2-fallback.md).
