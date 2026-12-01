# Contributing to Pixel Knight Neon

Setup, the way a change moves, what a test looks like, and what a PR should contain. Task-sized edits (a room, a foe, a key) are in [HOWTO.md](./HOWTO.md). Module roles are in [ARCHITECTURE.md](./ARCHITECTURE.md).

This branch is a proposal. Do not treat a merge here as a decision in [SPEC.md](../../SPEC.md).

## Setup

Node 20 or newer.

```sh
npm install
npm run dev
```

`npm run dev` starts Vite (`vite.config.ts`, `base: './'`). The page shell is `index.html`. `src/main.ts` calls `bindHud` and `createGame`.

| Check | Command |
|---|---|
| Types and production bundle | `npm run build` |
| Pages subpath | `npm run build -- --base /Untitled-Browser-Game/pilots/pixel-knight-neon/` |
| Types only | `npm run typecheck` |
| Logic tests | `npm test` |
| One suite | `node --experimental-strip-types --test tests/pk-region.test.mjs` |
| Doc paths | `node docs/pixel-knight/check-links.mjs` |
| Local production server | `npm run preview` |

`npm test` is `node --experimental-strip-types --test tests/*.test.mjs`. `tsconfig.json` is strict (`strict`, `noUnusedLocals`, `noUnusedParameters`). Leave those flags on.

Append `?gl=1` on the dev URL to force the WebGL2 backend. Without it, `createGame` uses `WebGPURenderer` and falls back when WebGPU is missing.

## Workflow

1. Branch from `pilot/pixel-knight-neon`. Do not commit gameplay and docs that you do not own onto someone else's branch.
2. Read the how-to for the task. Change the data module first (`src/region.ts`, `src/bestiary.ts`, `src/shop.ts`, …). Touch `src/game.ts` only for wiring the table does not already perform.
3. Add a test. Run the one file, then `npm test`.
4. Run `npm run typecheck` before you push. `npm run build` is the full check.
5. If you cited a new path in `docs/pixel-knight/` or `AGENTS.md`, run `node docs/pixel-knight/check-links.mjs`.
6. Open a pull request into `pilot/pixel-knight-neon`. Do not force-push.

Commit subjects are short and imperative (`Add a saltglass lore page`). A spec-only commit starts with `spec:`.

## Test pattern

Suites are plain `node:test` modules. They import the TypeScript source. They do not boot three.js. The reason is [adr/0004-node-test-pure-modules.md](./adr/0004-node-test-pure-modules.md).

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

const region = await import('../src/region.ts');

test('Region::test_saltglass_still_audits', () => {
  assert.deepEqual(region.auditReachability(), []);
  assert.ok(region.AREAS.some((area) => area.id === 'saltglass-cache'));
});
```

Name tests `Suite::test_what_it_locks`. Put the new case in the suite that already owns that table:

| You changed | Suite |
|---|---|
| `src/region.ts`, reachability | `tests/pk-region.test.mjs` |
| `src/quest.ts` | `tests/pk-quest.test.mjs` |
| `src/bestiary.ts`, `src/codex.ts` journal notes | `tests/pk-bestiary.test.mjs`, `tests/pk-codex.test.mjs` |
| Gale wing content | `tests/pk-content.test.mjs` |
| `src/shop.ts` | `tests/pk-shop.test.mjs` |
| `src/sidequests.ts` | `tests/pk-side.test.mjs` |
| `src/setpieces.ts` | `tests/pk-arena.test.mjs` |
| `src/settings.ts` | `tests/pk-settings.test.mjs` |
| `src/pacing.ts` | `tests/pk-pace.test.mjs` |
| `src/storyflow.ts` save key | `tests/pk-hook.test.mjs` |
| `src/extrasave.ts` | `tests/pk-hook3.test.mjs` |
| A call that only exists inside `createGame` | a `readFileSync` assertion, same style as `tests/pk-wire.test.mjs` |

**Do not weaken a test.** Do not delete an assertion, skip a case, or widen an expected value to make red turn green. Two locks bite often:

- `Bestiary::test_existing_stats_unchanged` in `tests/pk-bestiary.test.mjs` pins HP for `beetle`, `skeleton`, `wisp`, `golem`, `boss`, `shade`, `moth`, `bulwark`, `lancer`, `chanter`, and `seneschal`.
- `Region::test_no_softlock` in `tests/pk-region.test.mjs` requires `auditReachability()` to be `[]` and exactly one area with `boss: true`.

If the change is genuinely a new invariant, replace the old assertion with a stricter one that names the new fact, in the same commit, and say why in the PR. Deleting the test is not that.

## Pull requests

- State what the player can do after the change, and which file owns it.
- List the test you added and the command you ran.
- Say if a number is a placeholder. Do not mark it **Decided** in `SPEC.md`.
- Screenshots help for HUD work. Logic-only changes can point at the test name.
- No tokens, `.env` files, or private hostnames. `.github/workflows/deploy.yml` does not run gitleaks. Scan the diff before you push.
- Do not commit `node_modules/`, `dist/`, or `.claude/settings.local.json`.

## Asset credits

Sprites under `public/px/` are the `pixel_32` pack from Kyle Durepos's [mojomast/assetrizz](https://github.com/mojomast/assetrizz), MIT, public use allowed. The license note in this repo is [CREDITS.md](../../CREDITS.md).

A new PNG copied from that pack needs a line in `CREDITS.md` and a load path through `pxUrl` (`src/assets.ts`). Do not drop the copyright notice. Procedural meshes (`src/foemodels.ts`, `src/propkit.ts`) and procedural audio (`src/audio.ts`) are not assetrizz files. Normal maps are generated in `loadBank`, not shipped as textures.

## Secrets and git

Never commit a credential. Never force-push. If a published Pages URL is part of a bug report, the public path is `/Untitled-Browser-Game/pilots/pixel-knight-neon/`.
