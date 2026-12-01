# node:test over pure modules, not a booted renderer

- Status: Accepted for the Pixel Knight Neon pilot (2026-12-01)
- Not a SPEC.md decision

## Context

The sim lives inside `createGame`, which constructs `WebGPURenderer` and touches `localStorage` and the DOM. Content bugs (a one-way door, a shop id typo, a quest that points at a missing room) are easier to catch without a GPU. The project already uses Node's test runner rather than a second test dependency.

## Decision

`npm test` runs `node --experimental-strip-types --test tests/*.test.mjs` (Node 20+). A suite imports the TypeScript module under test, for example `await import('../src/region.ts')`, and asserts on exported data and pure functions: `auditReachability`, `auditQuests`, `buy`, `ArenaRun`, `parseSave`, `evaluate`. Wiring that only exists inside `createGame` is checked by reading `src/game.ts` as text, as `tests/pk-wire.test.mjs` does for `audio.setArea(` and `combatLevel(`. Tests do not construct `WebGPURenderer`.

Modules meant to be imported this way stay free of value imports from `three` and of DOM access. `src/shop.ts`, `src/sidequests.ts`, `src/setpieces.ts`, `src/pacing.ts`, `src/bestiary.ts`, and `src/storyflow.ts` follow that. `src/region.ts` only type-imports `src/rooms.ts`, so the stripper erases the edge and the region tests still load.

## Consequences

- A content change should add a `test()` in the matching `tests/pk-*.test.mjs` file. Do not delete or loosen an existing assertion to go green.
- `tests/pk-bestiary.test.mjs` locks HP for the original eleven kinds. `tests/pk-region.test.mjs` locks a single `boss: true` area and an empty audit.
- Rendering regressions are outside this suite. `npm run build` is the compile check. Browser play is still a human pass.
- Pulling `three` into a pure module as a value import will break `npm test` for every suite that loads that module.
