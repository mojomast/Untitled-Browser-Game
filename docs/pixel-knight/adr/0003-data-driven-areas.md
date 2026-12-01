# Data-driven area graph

- Status: Accepted for the Pixel Knight Neon pilot (2026-12-01)
- Not a SPEC.md decision

## Context

Seeded runs were first a short chain of room kinds. Ability gates (Phase Step, Rook Climb, the Hook) need a fixed layout: a seed that rolls a locked door in front of the verb that opens it can softlock the run. The seed should still vary foes, relic offers, and the Moonwell pact.

## Decision

`AREAS` in `src/region.ts` is the map. Each `AreaDef` has an `AreaId`, a `RoomKind`, grid `col`/`row`, `links` with a `Gate` (`open`, `phase`, `climb`, `grapple`, or `shortcut`), and optional `grant`, `shrine`, `secret`, `boss`, `miniboss`, and `squad`. `auditReachability` walks from `courtyard`, picking up verbs and shortcuts, and returns a list of problems. `linkPassable` is the single rule for "can the knight use this door". `src/quest.ts` stores the main line as `QUESTS` and checks it with `auditQuests` against that graph. `enterArea` in `src/game.ts` builds a room from the definition. `makeBlueprint` still rolls dressing from the seed. The seed does not roll gates.

## Consequences

- A new room is a row in `AREAS` plus a matching reverse link. `tests/pk-region.test.mjs` fails if `auditReachability()` is not empty, if two areas share a cell, or if a door has no opposite.
- The critical path grants `phase`, then `climb`, then `grapple`, once each. `tests/pk-quest.test.mjs` locks that order.
- Exactly one area has `boss: true` (`sanctum`). A second final-boss room has to update that assertion on purpose. See the boss how-to.
- `src/region.ts` type-imports `RoomKind` from `src/rooms.ts`, and `src/rooms.ts` value-imports `AREAS`. That cycle is recorded in the architecture coupling list.
