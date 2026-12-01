// Approved test (coordinator, wave 5: fixes + E2E hook). Run:
//   node --experimental-strip-types --test tests/lf-wave5.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const Z = await import('../src/game/zones.ts');
const C = await import('../src/game/content.ts');
const A = await import('../src/game/achievements.ts');

test('Fix5::test_hush_grove_needs_the_whole_route', () => {
  assert.ok(!Z.reachableZones(['burrow']).includes('hush'), 'burrow alone cannot reach Hush Grove (the orchard needs pounce)');
  assert.ok(Z.reachableZones(['pounce', 'burrow']).includes('hush'));
  for (const zone of Z.ZONES) {
    for (const route of C.CONTENT_LINKS) if (route.b === zone.id) for (const need of route.needs) assert.ok(zone.needs.includes(need), `${zone.id} needs ${need}`);
  }
});

test('Fix5::test_secret_total_counts_every_secret', () => {
  const withSecret = Z.ZONES.filter((zone) => zone.secret).length;
  assert.equal(A.SECRET_TOTAL, withSecret, 'one secret per zone secret, new wings included');
  assert.equal(typeof A.countSecrets, 'function');
  assert.equal(A.countSecrets(['veil-mire', 'veil-gale', 'relic-3']), 1, 'veil shortcuts are not secrets');
  assert.equal(A.countSecrets(['relic-3', 'relic-3', 'court-cache']), 2, 'duplicates count once');
  const game = src('src/game/game.ts');
  assert.ok(!/Math\.min\(SECRET_TOTAL,\s*store\.data\.secrets\.length\)/.test(game), 'game no longer counts raw save entries');
  assert.ok(game.includes('countSecrets('), 'game counts through countSecrets');
});

test('Fix5::test_walkers_cannot_cross_the_glass_crack', () => {
  assert.equal(typeof C.inHopCrack, 'function');
  for (const c of C.HOP_CRACKS) assert.equal(C.inHopCrack(c.x, c.z), true);
  assert.equal(C.inHopCrack(0, 0), false);
  const foes = ['src/game/enemies.ts', 'src/game/foes2.ts', 'src/game/foes3.ts', 'src/game/collision.ts'].map(src).join('\n');
  assert.ok(foes.includes('inHopCrack('), 'enemy movement refuses steps into the glass crack');
});

test('E2E::test_game_exposes_a_test_only_hook', () => {
  const game = src('src/game/game.ts');
  assert.ok(game.includes('__lfE2E'), 'window.__lfE2E hook');
  assert.ok(/e2e=1/.test(game) || /get\(['"]e2e['"]\)/.test(game), 'hook only when ?e2e=1');
  for (const m of ['state(', 'teleport(', 'autoStep(', 'grant(']) assert.ok(game.includes(m), 'hook method ' + m);
  const script = src('scripts/e2e-playthrough.mjs');
  assert.ok(script.includes('__lfE2E') && script.includes('autoStep'), 'playthrough script drives the hook');
});
