# How to change Pixel Knight

Each recipe names the files and functions that already perform the task, a minimal sketch, and the test to add. Read [ARCHITECTURE.md](./ARCHITECTURE.md) if you need the caller, and [GLOSSARY.md](./GLOSSARY.md) if a word is ambiguous. Setup and the "do not weaken tests" rule are in [CONTRIBUTING.md](./CONTRIBUTING.md).

`src/game.ts` exports `createGame`. The functions named below (`enterArea`, `sim`, `applyShopEffect`, …) are closures inside it. Search for `const enterArea` in that file.

## Add an area or a room

An area is a row in `AREAS` (`src/region.ts`). A room kind is the mesh template (`RoomKind` in `src/rooms.ts`). Prefer a new `AreaId` on an existing kind. Add a new `RoomKind` only when `buildRoom` needs a new layout branch.

Also update, when the room should not look like a copy:

- `AREA_CARDS` in `src/story.ts` (title and subtitle)
- `INTENSITY` in `src/pacing.ts` (the file's own comment says the ids are duplicated on purpose so the module stays import-free)
- `REST_AREAS` in `src/pacing.ts` if the room must never spawn foes
- `THEMES` in `src/sound/score.ts` if it should not inherit the courtyard theme (`themeFor` falls back to `courtyard`)
- `AREA_DRESS`, `AREA_KITS`, and maybe `AREA_SQUADS` in `src/areadress.ts` if it needs its own palette or foe list
- `AREA_TOTAL` in `src/achievements.ts` if the "visit every area" achievement should include it (`codexTotals` in `createGame` already uses `AREA_COUNT`)

Give the new id a unique `col` and `row` inside 0..8. Every link needs a reverse link. `opposite` is the matching direction. Gates on the way in and the way out are allowed to differ (the return is often `open`).

```ts
// src/region.ts — AreaId union plus one AREAS row
{
  id: 'salt-stair',
  kind: 'crypt',
  col: 0,
  row: 4,
  size: 'normal',
  title: 'Salt Stair',
  landmark: 'A stair cut into the salt glass',
  squad: 'default',
  fogNear: 12,
  fogFar: 36,
  fill: 0xc4a0e0,
  links: [{ dir: 'e', to: 'saltglass-cache', gate: 'open' }],
}
// On saltglass-cache.links, add the reverse:
// { dir: 'w', to: 'salt-stair', gate: 'open' }
```

`enterArea` reads the definition, calls `makeBlueprint` and `buildRoom`, and places a grant, shrine, secret, or `GEAR_PLACEMENTS` pickup. You do not add a door mesh by hand.

Test: extend `tests/pk-region.test.mjs`. Keep `assert.deepEqual(R.auditReachability(), [])` and the opposite-link loop. Add a case that the new id is reachable with the verbs you intended, using `reachable` from `src/quest.ts`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

const region = await import('../src/region.ts');
const quests = await import('../src/quest.ts');

test('Region::test_salt_stair_opens_with_the_hook', () => {
  assert.deepEqual(region.auditReachability(), []);
  const hooked = quests.reachable(new Set(['phase', 'grapple']));
  assert.equal(hooked.has('salt-stair'), true);
  assert.equal(quests.reachable(new Set()).has('salt-stair'), false);
});
```

`tests/pk-pace.test.mjs` will fail if `INTENSITY` has no key for the new id. Add the number there too.

## Add an enemy

Data alone is not enough. A kind that is missing from the `updateEnemy` chain uses the beetle charge, because that branch is the final `else`.

1. Add the id to `EnemyKind` in `src/enemy.ts`.
2. Add a `FoeSpec` to `BESTIARY` in `src/bestiary.ts` (`foeSpec` throws on an unknown kind). HP at least 1, radius above 0.2 and below 1.5, `teleSeconds` from 0.3 to 1.6, a unique `counter` of at least 12 characters. Those bounds are what `tests/pk-bestiary.test.mjs` checks.
3. Add three `JOURNAL` notes in `src/codex.ts` (20 to 200 characters each). `Codex::test_journal_covers_bestiary` requires every bestiary kind.
4. In `createEnemy`, set tint and the starting `teleKind`. In `updateEnemy`, add an `else if (e.kind === '...')` next to the closest existing foe (see `caster` and `harrier`). In `strikeEnemy`, add a block or deflect only if the foe has one (the sentinel and the charger already do).
5. In `spawnFoe` (`src/rooms.ts`), pick an existing `Bank` texture (`bank.beetle`, `bank.skeleton`, `bank.wisp`, or `bank.golem`) and a width and height. New Gale foes reuse those four sheets.
6. Optional mesh: a branch in `attachFoeModel` (`src/foemodels.ts`).
7. Put the kind on a room via `squad` in `src/region.ts` or `AREA_SQUADS` in `src/areadress.ts`. `buildRoom` applies `AREA_SQUADS` last and replaces the default spawn.

```ts
// src/bestiary.ts
{
  kind: 'glint',
  name: 'Salt Glint',
  hp: 3,
  radius: 0.4,
  poise: 2,
  teleSeconds: 0.6,
  counter: 'Step off the glint and heavy the recovery.',
  role: 'fodder',
  tint: 0xd0c0ff,
}
```

```ts
// src/areadress.ts
'salt-stair': ['glint', 'glint', 'burrower'],
```

Test: add the kind in `tests/pk-bestiary.test.mjs` (do not edit `OLD_HP`) and assert `foeSpec('glint').role`. Assert the squad contains it the way `tests/pk-content.test.mjs` checks `AREA_SQUADS`.

## Add a boss

There are two patterns already.

**Final boss of the run.** Only `sanctum` has `boss: true`. `buildRoom` spawns `kind: 'boss'` for `RoomKind` `'boss'`. `spawnEnemy` passes `variant: 'warden'` when `rules.ashWarden` is set, which `rulesFor` sets for the Glass Vow (`oathId === 'glass'`). The other variant is `'sovereign'`. `wakeBoss` runs from `loadRoom` when the preview room is a boss, and the sanctum path is `enterArea`. A second area with `boss: true` fails `Region::test_no_softlock` (`tests/pk-region.test.mjs`), which asserts the count is 1. Keep that assertion. Point it at the single area that should end the run, or replace it with an assertion that names both areas if the design really has two. Do not delete it.

**Miniboss or phased elite.** Set `miniboss: true` on the area and spawn a normal `EnemyKind`. The Gale Harrier is `kind: 'harrier'` in `AREA_SQUADS['gale-aerie']`, with phase two in `strikeEnemy` (`e.hp <= e.maxHp * 0.5`). The Chain Seneschal is `squad: 'seneschal'`, which `buildRoom` spawns as `kind: 'seneschal'`.

```ts
// A new phased elite follows harrier, not a second boss: true area.
// src/enemy.ts, inside strikeEnemy, after the harrier phase check:
if (e.kind === 'glintlord' && e.hp <= e.maxHp * 0.5 && e.pattern < 2) {
  e.pattern = 2;
}
```

The sketch is the shape. The real phase-two flag for the harrier is `didSummon` plus the HP test in `strikeEnemy`. Copy that, do not invent a parallel boss flag.

Test: `tests/pk-region.test.mjs` still sees one `boss: true`. `tests/pk-content.test.mjs` is the model for a miniboss area (`gale-aerie` has `miniboss: true` and a squad). Assert `foeSpec` HP stays under `foeSpec('seneschal').hp` unless you mean to exceed it.

## Add an upgrade or an ability gate

**Door behind a verb that already exists** (`phase`, `climb`, `grapple`). Set `gate` on the `Link`. Do not add a fourth verb to open one room. `tests/pk-quest.test.mjs` requires the grant order `phase`, then `climb`, then `grapple`, and `tests/pk-region.test.mjs` requires those three grants once each.

```ts
// src/region.ts, on the room that holds the door
{ dir: 'w', to: 'saltglass-cache', gate: 'grapple' }
```

`reachable` in `src/quest.ts` is the check. `enterArea` blocks the door through `linkPassable`.

**Permanent pickup, same shape as Gale Dash.** Add a `GearId` in `src/gear.ts`, a flag on `WorldGear`, a row in `GEAR_PLACEMENTS` (area id, `x`, `z`, label), and a line in `computeBuildStats` (`src/relics.ts`). `enterArea` already spawns `GEAR_PLACEMENTS` when `hasGear` is false. `grantGear` persists it on the meta save.

```ts
// src/gear.ts
export type GearId = 'dash-strike' | 'charm-slot' | 'salt-lens';

export const GEAR_PLACEMENTS = {
  'gale-loft': { id: 'dash-strike', x: -6.4, z: 5.4, label: 'GALE DASH' },
  'saltglass-cache': { id: 'charm-slot', x: -5.4, z: 4.8, label: 'HEART LOCKET' },
};
```

`hasGear` and `grantGear` switch on the id. Extend both, or the new id falls through to the charm flag. Also extend `readGear`.

**Sanctuary rank (paid with meta shards).** Add a `MetaUpgradeKey` and a row in `META_UPGRADES` (`src/meta.ts`). `buyUpgrade` and `upgradeCost` already handle any row. Fold the rank into `computeBuildStats`. The title screen lists `META_UPGRADES` from `bindHud`.

**Run relic.** Add a `RelicId` and a `RELICS` row (`tag`, `name`, `blurb`). `rollRelicOffers` will offer it. Teach `computeBuildStats` what the id does, or it is a blank card.

Test: for a gate, assert `reachable` with and without the verb (`tests/pk-content.test.mjs` does this for `saltglass-cache`). For gear, assert `grantGear` is idempotent and that `computeBuildStats` changes the field you hooked up. Import `src/gear.ts` and `src/relics.ts`. Do not import `src/game.ts`.

## Add a main-quest step

Edit `QUESTS` in `src/quest.ts`. Each step has `id`, `title`, `hint`, `voice`, `speaker`, `target` (an `AreaId`), and `done` (`verb`, `clear`, `enter`, or `boss`). `auditQuests` checks that each target is reachable with only the verbs earned by earlier steps. `questIndex` is what the tracker shows. `tickQuest` inside `createGame` calls it.

The current line grants `phase`, then `climb`, then `grapple`, then clears `belfry` and `bell-spire`, then the boss. `Quest::test_unlocks_in_gate_order` locks that verb order and requires the last step's `done.kind` to be `boss`. Insert a step without reordering those three verbs, and keep a boss step last.

```ts
// src/quest.ts
{
  id: 'salt-stair',
  title: 'The Salt Stair',
  hint: 'Hook west from the Saltglass Cache and climb the stair.',
  voice: 'The cache keeps one more step, cut into the glass.',
  speaker: 'Lantern Rook',
  target: 'salt-stair',
  done: { kind: 'enter', area: 'salt-stair' },
}
```

`questHint` replaces `{dodge}` and `{grapple}` only. Other braces stay as text.

Test: `assert.deepEqual(Q.auditQuests(), [])` in `tests/pk-quest.test.mjs`, plus a `questIndex` case. `tests/pk-story.test.mjs` expects a script or card when the step has spoken lines. `queueScript` looks up `SCRIPTS` in `src/story.ts` by key. Add a script only if the step should talk.

## Add a side quest

Add a `SideQuest` to `SIDE_QUESTS` in `src/sidequests.ts`. No renderer import. `giver` must be a key of `SPEAKERS` in `src/story.ts` (`lamp_lighter`, `well_keeper`, `map_apprentice`, or one of the display-name keys). `area` must be an `AreaId`. `addStoryToRoom` spawns a giver who is not already in `BARK_SPOTS`.

`kind` is `slay` (target is a bestiary kind, count at least 2), `visit` (target is an area id), `collect` (target `'lore'`), or `arena` (target is a set-piece id). `onEvent` ignores progress before `accept`. `turnIn` pays only when `sideStatus` is `'ready'`. `grantSideReward` adds shards, calls `addLore` for `reward.lore`, and shows `loreTitle`.

```ts
// src/sidequests.ts
{
  id: 'salt-count',
  title: 'Salt Count',
  giver: 'map_apprentice',
  area: 'courtyard',
  kind: 'slay',
  target: 'burrower',
  count: 3,
  reward: {
    shards: 28,
    lore: 'side-salt-count',
    loreTitle: 'Margin in Salt',
    loreBody: 'The apprentice marked three burrows and then stopped, because the fourth mark sank.',
  },
  lines: {
    offer: ['Three salt burrowers. I will not walk the cache myself.'],
    progress: ['Still short of three.'],
    done: ['Three. The margin can take the ink.'],
  },
}
```

`loreBody` on a side quest is not a `LORE` page. World pages are the next section. `journalData` in `createGame` appends side-quest pages whose reward carries `lore`, `loreTitle`, and `loreBody`.

Test: `tests/pk-side.test.mjs`. Drive `emptySide`, `accept`, `onEvent`, and `turnIn`. Assert a kill before `accept` does not increment, which is what `onEvent` already guarantees.

## Add a shop item

`STOCK` in `src/shop.ts` is pure data. `buy` and `priceFor` handle funds, the per-id `max`, the 1.4 repeat multiplier, and the 1.25 NG+ multiplier. Mira stays `MERCHANT` unless you are moving the shelf (`area: 'sanctuary'`, `speaker: 'lamp_lighter'`).

Map the new `effect` string in `EFFECT_PLANS` inside `src/extrasave.ts`. `applyShopEffect` in `createGame` already understands `heal`, `shield`, `maxHp`, `crit`, `dmg`, `riposte`, `speed`, `revealMap`, and `loreCompass`. Reuse one of those. A new field means extending `EffectPlan` and `applyShopEffect` together.

```ts
// src/shop.ts
{
  id: 'salt-draught',
  name: 'Salt Draught',
  desc: 'Restore two health pips. It tastes like the cache.',
  price: 20,
  max: 2,
  kind: 'consumable',
  icon: '✚',
  effect: 'heal2',
}

// src/extrasave.ts, inside EFFECT_PLANS
heal2: { heal: 2 },
```

`KNOWN_ITEMS` treats trinket ids as persistent items. A trinket also needs a branch in `startRun`, which already keeps `item.kind === 'trinket'`.

Test: `tests/pk-shop.test.mjs`. Assert `buy` fails with `'funds'` when the wallet is short, and that `priceFor` on a second purchase is higher. Do not weaken `Shop::test_stock`.

## Add an arena

Add a `SetPiece` to `SET_PIECES` in `src/setpieces.ts`. `area` must be an `AreaId`. `waves[].foes[].kind` must be an `EnemyKind`. `reward.item`, when present, is a `RelicId`. `ArenaRun.update(dt, alive)` emits one event per call: `intro`, then `wave`, then `clear`.

`currentSetPiece` in `createGame` matches `area` to the live area. `updateArena` seals the exits while `run.sealed` is true, spawns the wave, and grants the reward on `clear`. You do not write a new spawner if the kinds already exist.

```ts
// src/setpieces.ts
{
  id: 'salt-stair-watch',
  area: 'salt-stair',
  title: 'Salt Stair Watch',
  intro: 'The stair seals. Something moves under the glass.',
  outro: 'The glass goes still. The stair opens.',
  waves: [
    { foes: [{ kind: 'burrower', count: 2 }, { kind: 'splitter', count: 1 }], delay: 0.8 },
    { foes: [{ kind: 'charger', count: 1 }, { kind: 'burrower', count: 2 }], delay: 1.4 },
  ],
  reward: { shards: 20, item: 'glacial_signet' },
  hazard: 'gusts',
}
```

`hazard` is stored for the wiring layer. Existing values are `gusts`, `resonance`, and `blades`. A new hazard string does nothing until `updateArena` reads it.

Dying or leaving calls `reset` on the `ArenaRun`. `parseExtra` drops arena ids that are not in `SET_PIECES`.

Test: `tests/pk-arena.test.mjs`. Construct `new ArenaRun(piece)`, call `start()`, then `update(dt, 0)` until `clear`. Assert the wave count. Keep the existing set-piece ids in place.

## Add a journal or lore entry

**World page.** Append a `LorePage` to `LORE` in `src/codex.ts`. `area` is an `AreaId`. `dx` and `dz` are fractions of the room half-extent in -0.85..0.85, off the center and the door lines. `addStoryToRoom` places one mesh per page at `dx * halfW`, `dz * halfD` and skips ids already in `save.lore`. `collectLore` calls `addLore`. Bump `LORE_TOTAL` in `src/achievements.ts` if the "all lore" achievement should include the page. Title length 3..32 and body 40..360 are what `tests/pk-codex.test.mjs` enforces.

```ts
// src/codex.ts
{
  id: 'salt-stair-riser',
  area: 'salt-stair',
  title: 'Riser Count',
  dx: 0.5,
  dz: -0.4,
  body: 'Someone numbered the salt steps and stopped at forty. The forty-first is only a shine.',
}
```

**Bestiary note.** Three strings on `JOURNAL[kind]` in the same file. That is required for a new foe, not optional.

**Side-story page.** Use `reward.lore` on a side quest (see above). It is not placed in the room.

Test: extend `Codex::test_lore_pages` with the new id, or rely on the loop that already walks `LORE` and add one assert that the id is unique and the area exists. `tests/pk-codex.test.mjs` already rejects a bad `dx`.

## Add an achievement

Append to `ACHIEVEMENTS` in `src/achievements.ts`. `check` reads a `RunStats`. `evaluate` returns ids that are newly true. `checkAchievements` in `createGame` calls `evaluate`, then `addAchievements`, then `showAchievementToast`. None of the current checks pass on `emptyStats()`. Keep it that way: finishing, a kill count, a combo, or a rank.

`RunStats` fields today: `time`, `deaths`, `kills`, `killsByKind`, `damageTaken`, `lore`, `secrets`, `areas`, `maxCombo`, `bossDown`, `difficulty`, `cycle`, `perfectBoss`. `handleEnemyDeath` increments `runStats.killsByKind`. `syncRunStats` copies time, kills, damage, lore, areas, and max combo, and it does not clear the kill map. A brand-new stat still has to be written beside that increment or inside `syncRunStats`, or `check` keeps seeing the `emptyStats()` zero.

```ts
// src/achievements.ts
{
  id: 'salt-clear',
  title: 'Salt on the boots',
  desc: 'Defeat 10 salt burrowers in one run.',
  icon: '▣',
  check: (s) => (s.killsByKind.burrower ?? 0) >= 10,
}
```

Confirm `syncRunStats` copies `killsByKind` before you depend on it. If it does not, add the assignment next to the other `runStats` writes rather than counting inside the achievement module.

Test: import `src/achievements.ts` in a new `test()` ( `tests/pk-ends.test.mjs` already imports the module for the results screen). Assert `evaluate(emptyStats(), [])` does not include the id, and that a stats object with 10 burrower kills does. Do not make `first-dawn` unlock from an empty run.

## Add a setting

`Settings` and `defaultSettings` live in `src/settings.ts`. `parseSettings` drops unknown or out-of-range values. `serializeSettings` writes the JSON stored under `pixel-knight-neon-settings-v1`.

1. Add the field to `Settings`, `defaultSettings`, and `parseSettings`.
2. Add a control in `SettingsMenu` (`src/settingsui.ts`) on one of the tabs `audio`, `controls`, `display`, `accessibility`.
3. Apply it in `applySettingsLive` inside `createGame`. Volume already calls `audio.setVolume`, `audio.setMusicVolume`, and `audio.setSfxVolume`. A palette uses `PALETTES` and CSS variables on `document.documentElement`.

```ts
// src/settings.ts, on Settings
rumble: boolean;

// defaultSettings()
rumble: true,

// parseSettings, beside the other booleans
rumble: record.rumble !== false,
```

Prefer a field the live `Settings` type does not already have. Screen shake, damage numbers, quest tracker, glyph scheme, text size, colour-blind palette, reduced motion, and hold-to-skip are already there. Gamepad rumble as a player option also exists on `AccessibilityOpts` (`src/meta.ts`, key `pixel_knight_neon_opts_v1`) via `toggleOption('rumble')`. Read both before adding a second copy.

Test: `tests/pk-settings.test.mjs`. Assert `parseSettings` of a bad JSON string returns `defaultSettings()` values, and that your field survives a round trip through `serializeSettings` and `parseSettings`.

## Add a key binding

Keyboard and gamepad are two lists.

**Keyboard, the settings menu.** Add the name to `ACTIONS` in `src/settings.ts`, a default in `DEFAULT_BINDS`, a label in `ACTION_LABELS` inside `src/settingsui.ts`, and the same code list in `DEFAULT_KEY_BINDS` in `src/input.ts`. Add a boolean on `Buttons` and return it from `edges()`. `applySettingsLive` already does `input.setBinds({ ...settings.binds })`. In `frame`, read `edges.yourAction` next to `edges.map` or `edges.journal`.

**Gamepad.** `Action` and `ACTIONS` in `src/pad.ts` are a shorter set (`attack`, `heavy`, `dodge`, `spin`, `javelin`, `swap`, `riposte`, `grapple`, `map`, `pause`, `confirm`). `defaultBinds`, `loadBinds`, and `saveBinds` use key `pixel_knight_neon_binds_v2`. `armRebind` in `createGame` writes that store. `Input.setBinds` accepts either a `Binds` object or a `Record<string, string[]>`. Journal is keyboard-only today: `edges()` ORs `boundKey('journal')` with a fixed pad button, not a `pad.ts` action.

```ts
// src/settings.ts ACTIONS already includes 'journal'.
// A new keyboard action follows that entry:
// ACTIONS: add 'photo'
// DEFAULT_BINDS.photo = ['KeyH']
// src/input.ts Buttons: photo: boolean
// edges(): photo: boundKey('photo')
```

```ts
// src/game.ts, inside frame, next to edges.journal
if (edges.photo) openJournal();
```

Use the real handler you intend. `openJournal` is the closure that toggles `JournalPanel`.

Test: `tests/pk-settings.test.mjs` walks `ACTIONS` and default codes. Assert the new action has a non-empty default and that `rebind` rejects an empty code. `RebindResult` is the return type of `rebind`.

## Add a UI panel

Two styles exist.

**Always-on HUD** (health, objectives): markup and CSS in `index.html`, behavior in `bindHud` (`src/hud.ts`). `main.ts` passes callbacks into `createGame`. Follow an existing id such as the settings button (`settings-btn`) which `createGame` binds with `document.getElementById`.

**Modal panel** (journal, shop, settings): a class that builds its own DOM and does not import `src/game.ts`. `JournalPanel`, `ShopPanel`, and `SettingsMenu` are the three. `frame` routes pad edges while the panel is open (`journal.nav`, `shop` input, `settingsMenu.nav` / `press` / `back`) and still calls `post.pipeline.render()`.

Copy `SettingsMenu`: constructor options with `onChange` and `onClose`, `open(settings)`, `isOpen()`, `nav(dx, dy)`, `press()`, `back()`. Construct it next to `const settingsMenu = new SettingsMenu` and add a branch in `frame` before `sim` runs.

Test: a source assertion, the way `Codex::test_journal_panel_ui` in `tests/pk-codex.test.mjs` checks that `src/journal.ts` exports `JournalPanel` and does not import `src/game.ts`. Assert the same for the new file. Behavior that is pure (layout math, price text) belongs in a module with no DOM and gets a direct `node:test`.

## Add a sound or an asset

**Area music.** Add a `Theme` to `THEMES` in `src/sound/score.ts` keyed by the area id (`bpm`, `root`, `scale`, `mood`). `enterArea` calls `audio.setArea(id)`. `themeFor` uses the courtyard theme when the key is missing. `AudioBus.tick` schedules `barEvents`. There is no music file.

**One-shot.** Add a method on `AudioBus` in `src/audio.ts` next to `swing`, `door`, or `relic`, using the existing oscillator voices. Call it from the closure that already plays that moment (`audio.relic()` inside `collectLore` is the pattern). `stinger` kinds are `'clear' | 'secret' | 'grant' | 'boss' | 'death'`. A new stinger kind means extending that union and the `STINGERS` table.

**Sprite.** Put the PNG under `public/px/` (or `public/px/props/`, `public/px/portraits/`, `public/px/vfx/`). `loadImage` in `src/assets.ts` prefixes `pxUrl`, which uses `import.meta.env.BASE_URL`. Add the `loadImage` call inside `loadBank` and a field on `Bank` if gameplay code must refer to it. Credit the file in `CREDITS.md`. The pack is MIT `pixel_32` by Kyle Durepos (mojomast/assetrizz). See [CONTRIBUTING.md](./CONTRIBUTING.md).

```ts
// src/assets.ts, inside the Promise.all that feeds loadBank
loadImage('props/salt_shard.png'),
```

```ts
// src/sound/score.ts
'salt-stair': {
  id: 'salt-stair',
  bpm: 80,
  root: 46,
  scale: [0, 2, 3, 5, 7, 8, 10],
  mood: 'dry minor stair',
},
```

Test: for music, import `src/sound/score.ts` and assert `themeFor('salt-stair').id === 'salt-stair'` and `themeFor('missing')` is the courtyard theme. For a sprite, assert the file exists with `existsSync`, the way `tests/pk-story.test.mjs` checks portraits under `public/`. An existing prop in that folder is `public/px/props/chest_closed.png`. Do not assert a URL with a leading slash. Dressing logic (not file presence) is what `tests/pk-dress.test.mjs` locks, via `buildPropLayer` and `roomExtent`.

## Tune difficulty or balance

Change the table that owns the number. Do not scatter a multiplier inside `sim` if a field already exists.

| Feel | Edit |
|---|---|
| Knight speed, dodge, hitstop, camera, weapon damage | `TUNE` and `WEAPONS` in `src/tune.ts` |
| Story / Normal / Hard HP, damage, telegraph, heals | `DIFFICULTIES` in `src/pacing.ts` |
| Extra bodies on hard and NG+ | `foeBudget` and `ngPlus` in `src/pacing.ts` |
| Per-foe HP, poise, wind-up | `BESTIARY` in `src/bestiary.ts`, then the matching branch in `updateEnemy` if the tell changed |
| Relic and meta-upgrade math | `computeBuildStats` in `src/relics.ts` |
| Shop prices | `price` on the `ShopItem`, or the exponents inside `priceFor` |
| Oath and modifier multipliers | `OATHS` and `MODIFIERS` in `src/runmods.ts` |
| Intensity curve | `INTENSITY` in `src/pacing.ts` |

`rulesFor` copies `runMods.foeHp`, `eliteChance`, and `remix` onto `RoomRules`. `foeScale` multiplies Thick Shell (`thickShell` → 1.35) and `runMods.foeHp`. Change `DIFFICULTIES` or the modifier table before adding another multiplier in `foeScale`.

Original foe HP is locked by `Bestiary::test_existing_stats_unchanged`. To change one of those eleven numbers, change the expected value in that test in the same commit and say why. Do not delete the test. New kinds are not in `OLD_HP` and can take a new number freely, inside the ranges in `Bestiary::test_specs_are_readable`.

Test: `tests/pk-pace.test.mjs` for `ngPlus` and `foeBudget` (rest areas stay at 0, hard is never below normal). `tests/pk-bestiary.test.mjs` for a foe stat. A relic number gets a direct assert on `computeBuildStats`.
