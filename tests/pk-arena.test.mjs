// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/pk-arena.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const AREAS = (await import('../src/region.ts')).AREAS;
const AREA_IDS = AREAS.map((a) => a.id);
const QUESTS = (await import('../src/quest.ts')).QUESTS;
const questArea = (s) => s.target;
const EDGES = AREAS.flatMap((a) => a.links.map((l) => [a.id, l.to]));
const nbrs = (id) => EDGES.filter((e) => e[0] === id || e[1] === id).map((e) => (e[0] === id ? e[1] : e[0]));
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BESTIARY = (await import('../src/bestiary.ts')).BESTIARY;
const HP = Object.fromEntries(BESTIARY.map((b) => [b.kind, b.hp]));
const SPEAKERS = (await import('../src/story.ts')).SPEAKERS;
const PACE = await import('../src/pacing.ts');
const AR = await import('../src/setpieces.ts');

test('Arena::test_set_piece_data', () => {
  assert.ok(AR.SET_PIECES.length >= 3);
  const areas = new Set();
  for (const sp of AR.SET_PIECES) {
    assert.ok(AREA_IDS.includes(sp.area), sp.id + ' area');
    assert.ok(!areas.has(sp.area), 'one set piece per area'); areas.add(sp.area);
    assert.ok(!PACE.REST_AREAS.includes(sp.area), 'not in a rest area');
    assert.ok(!AREAS.filter((a) => a.kind === 'boss').map((a) => a.id).includes(sp.area), 'not the final boss room');
    assert.ok(PACE.INTENSITY[sp.area] >= 0.4, 'set pieces sit on the rising part of the curve');
    assert.ok(sp.title.length <= 32 && sp.intro.length <= 90 && sp.outro.length <= 90);
    assert.ok(sp.waves.length >= 3 && sp.waves.length <= 5, 'beginning, middle, end');
    let prev = 0;
    for (const w of sp.waves) {
      assert.ok(w.foes.length >= 1);
      for (const f of w.foes) { assert.ok(f.kind in HP && f.kind !== 'boss', 'real foe ' + f.kind); assert.ok(f.count >= 1 && f.count <= 6); }
      const hp = w.foes.reduce((s, f) => s + HP[f.kind] * f.count, 0);
      assert.ok(hp >= prev * 0.9, 'waves escalate'); prev = hp;
      assert.ok(w.delay >= 0.5 && w.delay <= 4);
    }
    assert.ok(sp.reward.shards > 0);
  }
});

test('Arena::test_arena_run_machine', () => {
  const sp = AR.SET_PIECES[0];
  const run = new AR.ArenaRun(sp);
  assert.equal(run.state, 'idle'); assert.equal(run.sealed, false);
  assert.deepEqual(run.update(1, 0), []);
  const ev0 = run.start();
  assert.equal(run.state, 'running'); assert.equal(run.sealed, true);
  assert.deepEqual(ev0, [{ type: 'intro', text: sp.intro }]);
  const evs = [];
  let alive = 0;
  for (let t = 0; t < 200 && run.state !== 'done'; t++) {
    for (const e of run.update(0.5, alive)) { evs.push(e); if (e.type === 'wave') alive = e.foes.reduce((s, f) => s + f.count, 0); }
    if (alive > 0 && t % 3 === 2) alive = 0;
  }
  assert.equal(evs.filter((e) => e.type === 'wave').length, sp.waves.length, 'every wave spawns once');
  assert.deepEqual(evs[evs.length - 1], { type: 'clear', text: sp.outro, reward: sp.reward });
  assert.equal(run.sealed, false, 'barrier drops on clear');
  assert.deepEqual(run.update(1, 0), []);
  const r2 = new AR.ArenaRun(sp); r2.start(); r2.update(5, 0); r2.reset();
  assert.equal(r2.state, 'idle'); assert.equal(r2.sealed, false, 'reset after the player dies');
});
