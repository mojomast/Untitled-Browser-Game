# Separate localStorage keys per concern

- Status: Accepted for the Pixel Knight Neon pilot (2026-12-01)
- Not a SPEC.md decision

## Context

A run now stores meta upgrades, a codex, a shop wallet, side quests, arena clears, settings, fog, and map pins. One JSON blob would let a broken shop save wipe the knight's upgrades. The keys also grew in two naming styles as later waves landed.

## Decision

Each concern has its own `localStorage` key and its own parser that returns a default on missing or invalid JSON. The keys in code today:

| Key | Where the string lives | Parser |
|---|---|---|
| `pixel_knight_neon_meta_v1` | `META_KEY` in `src/meta.ts` | `loadMeta` |
| `pixel_knight_neon_opts_v1` | `OPTS_KEY` in `src/meta.ts` | `loadOpts` |
| `pixel_knight_neon_binds_v2` | `BIND_KEY` in `src/pad.ts` | `loadBinds` |
| `pixel_knight_neon_setup_v1` | `SETUP_KEY` in `src/runmods.ts` | `loadSetup` |
| `pixel_knight_neon_coach_v1` | `KEY` in `src/coach.ts` | `loadCoach` |
| `pixel-knight-neon-codex-v1` | `SAVE_KEY` in `src/storyflow.ts` | `parseSave` |
| `pixel-knight-neon-extra-v1` | `EXTRA_KEY` in `src/extrasave.ts` | `parseExtra` |
| `pixel-knight-neon-settings-v1` | `SETTINGS_KEY` in `src/game.ts` | `parseSettings` |
| `pixel-knight-neon-map-fog-v1` | `FOG_KEY` in `src/game.ts` | `FogGrid` |
| `pixel-knight-neon-map-markers-v1` | `MARKER_KEY` in `src/game.ts` | `MarkerSet.parse` |

`parseExtra` only accepts known shop ids, side-quest ids, and set-piece ids. `createGame` writes the codex with `serialize` and the extra save with `serializeExtra`. `finishRun` banks remaining run shards into meta, then zeros the wallet. It does not rewrite the codex from the wallet.

## Consequences

- A bad extra save cannot reset upgrades or lore. Tests in `tests/pk-hook.test.mjs` and `tests/pk-hook3.test.mjs` pin `SAVE_KEY` and `EXTRA_KEY`.
- Two bind stores exist: settings keyboard binds, and `src/pad.ts` gamepad binds. See the key-binding how-to before adding an action.
- Underscore keys and hyphen keys are both live. Do not rename one without a migration. A new concern gets a new key, not a new field in an unrelated blob.
