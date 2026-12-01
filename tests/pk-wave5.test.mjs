// Approved test (coordinator, wave 5: E2E hook + playthrough incl. the Gale wing). Run:
//   node --experimental-strip-types --test tests/pk-wave5.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const Q = await import('../src/quest.ts');
const R = await import('../src/region.ts');

test('Chain5::test_every_quest_target_is_reachable_in_order', () => {
  const verbs = new Set();
  for (const step of Q.QUESTS) {
    assert.ok(R.AREAS.some((a) => a.id === step.target), step.id + ' target is a real area');
    assert.ok(Q.reachable(verbs).has(step.target), step.id + ' target reachable with verbs so far: ' + [...verbs].join(','));
    if (step.done.kind === 'verb') verbs.add(step.done.verb);
  }
  const all = Q.reachable(new Set(['phase', 'climb', 'grapple']));
  for (const id of ['gale-aerie', 'gale-loft', 'saltglass-cache']) assert.ok(all.has(id), id + ' reachable with every verb');
});

test('E2E::test_game_exposes_a_test_only_hook', () => {
  const game = src('src/game.ts');
  assert.ok(game.includes('__pkE2E'), 'window.__pkE2E hook');
  assert.ok(/e2e=1/.test(game) || /get\(['"]e2e['"]\)/.test(game), 'hook only when ?e2e=1');
  for (const m of ['state(', 'teleport(', 'autoStep(', 'grant(', 'defeatAll(']) assert.ok(game.includes(m), 'hook method ' + m);
});

test('E2E::test_playthrough_script_covers_the_chain_and_gale_wing', () => {
  const script = src('scripts/e2e-playthrough.mjs');
  assert.ok(script.includes('__pkE2E') && script.includes('autoStep'), 'drives the quest chain through the hook');
  for (const id of ['gale-aerie', 'gale-loft', 'saltglass-cache']) assert.ok(script.includes(id), 'visits ' + id);
  assert.ok(/Gale Harrier|harrier/.test(script), 'checks the Gale Harrier miniboss falls');
  assert.ok(/ending|credits|results/i.test(script), 'checks the ending plays');
  assert.ok(/pageerror/.test(script), 'fails on page errors');
});
