// Approved test (coordinator, modularity slice S3). Run:
//   node --experimental-strip-types --test tests/pk-mod-storage.test.mjs
// Saves go through a KeyValueStore port. Keys and formats stay the same, so existing saves still load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const S = await import('../src/ports/storage.ts');
const M = await import('../src/meta.ts');
const R = await import('../src/runmods.ts');
const CO = await import('../src/coach.ts');
const PD = await import('../src/pad.ts');
const B = await import('../scripts/check-boundaries.mjs');
const ROOT = new URL('..', import.meta.url).pathname;
const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };

test('Storage::test_memory_store_behaves_like_local_storage', () => {
  const s = S.createMemoryStore();
  assert.equal(s.getItem('a'), null);
  s.setItem('a', '1');
  assert.equal(s.getItem('a'), '1');
  s.removeItem('a');
  assert.equal(s.getItem('a'), null);
  const seeded = S.createMemoryStore({ k: 'v' });
  assert.equal(seeded.getItem('k'), 'v');
});

test('Storage::test_meta_and_opts_round_trip_under_the_old_keys', () => {
  const s = S.createMemoryStore();
  const m = M.loadMeta(s);
  assert.deepEqual(m, M.defaultMeta(), 'empty store gives defaults');
  m.questBest = 3;
  M.saveMeta(m, s);
  assert.ok(s.getItem('pixel_knight_neon_meta_v1'), 'same meta key as before');
  assert.equal(M.loadMeta(s).questBest, 3);
  const o = M.loadOpts(s);
  M.saveOpts({ ...o, rumble: false }, s);
  assert.ok(s.getItem('pixel_knight_neon_opts_v1'));
  assert.equal(M.loadOpts(s).rumble, false);
  assert.deepEqual(M.loadMeta(S.createMemoryStore({ pixel_knight_neon_meta_v1: '{bad json' })), M.defaultMeta(), 'corrupt save falls back');
  assert.doesNotThrow(() => M.saveMeta(m, broken));
  assert.deepEqual(M.loadMeta(broken), M.defaultMeta());
});

test('Storage::test_setup_coach_and_binds_round_trip', () => {
  const s = S.createMemoryStore();
  const setup = R.loadSetup(s);
  R.saveSetup(setup, s);
  assert.ok(s.getItem('pixel_knight_neon_setup_v1'));
  assert.deepEqual(R.loadSetup(s), setup);
  assert.equal(CO.loadCoach(s), 'move');
  CO.saveCoach('dodge', s);
  assert.equal(s.getItem('pixel_knight_neon_coach_v1'), 'dodge');
  assert.equal(CO.loadCoach(s), 'dodge');
  const b = PD.loadBinds(s);
  b.keys.attack = 'KeyZ';
  PD.saveBinds(b, s);
  assert.ok(s.getItem('pixel_knight_neon_binds_v2'));
  assert.equal(PD.loadBinds(s).keys.attack, 'KeyZ');
  assert.doesNotThrow(() => { R.saveSetup(setup, broken); CO.saveCoach('move', broken); PD.saveBinds(b, broken); });
});

test('Storage::test_only_the_adapter_touches_local_storage', () => {
  for (const f of ['src/meta.ts', 'src/runmods.ts', 'src/coach.ts', 'src/pad.ts', 'src/game.ts']) {
    assert.doesNotMatch(B.stripCode(src(f)), /\blocalStorage\b/, f + ' goes through the store');
  }
  assert.match(B.stripCode(src('src/adapters/storage-local.ts')), /\blocalStorage\b/);
  for (const k of ['pixel-knight-neon-settings-v1', 'pixel-knight-neon-map-fog-v1', 'pixel-knight-neon-map-markers-v1']) {
    assert.ok(src('src/game.ts').includes(k), 'game keeps key ' + k);
  }
  const found = B.scan(ROOT).found.map((v) => v.replace(/ \([^)]*\)$/, ''));
  assert.ok(!found.includes('meta.ts uses localStorage') && !found.includes('runmods.ts uses localStorage'));
});
