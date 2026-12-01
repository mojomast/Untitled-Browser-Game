// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/pk-pace.test.mjs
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
const P = await import('../src/pacing.ts');
const BOSS = AREAS.filter((a) => a.kind === 'boss').map((a) => a.id);
const REST_MUST = AREAS.filter((a) => a.kind === 'sanctuary').map((a) => a.id);
function route(a, b) {
  const prev = new Map([[a, null]]); const q = [a];
  while (q.length) { const c = q.shift(); if (c === b) break; for (const n of nbrs(c)) if (!prev.has(n)) { prev.set(n, c); q.push(n); } }
  const out = []; for (let c = b; c !== null && c !== undefined; c = prev.get(c)) out.unshift(c); return out;
}

test('Pacing::test_intensity_curve_shape', () => {
  assert.deepEqual(Object.keys(P.INTENSITY).sort(), AREA_IDS.slice().sort(), 'one value per area');
  for (const v of Object.values(P.INTENSITY)) assert.ok(v >= 0 && v <= 1);
  for (const b of BOSS) assert.equal(P.INTENSITY[b], 1, 'final boss is the climax');
  for (const [id, v] of Object.entries(P.INTENSITY)) if (!BOSS.includes(id)) assert.ok(v < 1, id + ' below the climax');
  for (const r of REST_MUST) assert.ok(P.REST_AREAS.includes(r), 'sanctuary is a rest area: ' + r);
  assert.ok(P.REST_AREAS.length >= 2);
  for (const r of P.REST_AREAS) assert.ok(P.INTENSITY[r] <= 0.3, 'rest area is calm: ' + r);
  for (const id of AREA_IDS) if (P.INTENSITY[id] >= 0.7)
    assert.ok(nbrs(id).some((n) => P.INTENSITY[n] <= 0.4), 'a rest beat next to the peak ' + id);
  const seq = QUESTS.map(questArea).map((a) => P.INTENSITY[a]);
  const h = Math.floor(seq.length / 2);
  const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  assert.ok(avg(seq.slice(h)) > avg(seq.slice(0, h)), 'rising sawtooth along the quest line');
  assert.equal(Math.max(...seq), seq[seq.length - 1], 'quest line ends on the climax');
});

test('Pacing::test_reward_cadence', () => {
  for (const k of Object.keys(P.REWARDS)) assert.ok(AREA_IDS.includes(k));
  assert.equal(P.rewardGap(['x', 'y', 'z']), 3);
  assert.equal(P.rewardGap([]), 0);
  const ids = QUESTS.map(questArea);
  for (let i = 1; i < ids.length; i++) {
    const path = route(ids[i - 1], ids[i]);
    assert.ok(P.rewardGap(path) <= 3, 'no more than 3 rooms without a reward from ' + ids[i - 1] + ' to ' + ids[i]);
  }
});

test('Pacing::test_difficulty_modes_and_ng_plus', () => {
  const d = Object.fromEntries(P.DIFFICULTIES.map((x) => [x.id, x]));
  assert.deepEqual(P.DIFFICULTIES.map((x) => x.id), ['story', 'normal', 'hard']);
  for (const x of P.DIFFICULTIES) assert.ok(x.name && x.blurb && x.blurb.length <= 80);
  assert.deepEqual([d.normal.foeHp, d.normal.foeDamage, d.normal.teleScale, d.normal.heal], [1, 1, 1, 1]);
  assert.ok(d.story.foeDamage < 1 && d.story.teleScale >= 1.25 && d.story.heal > 1, 'story: gentler, longer tells');
  assert.ok(d.hard.foeHp > 1 && d.hard.foeDamage > 1 && d.hard.teleScale < 1 && d.hard.teleScale >= 0.75, 'hard: faster tells, still readable');
  const n0 = P.ngPlus(d.normal, 0), n1 = P.ngPlus(d.normal, 1), n2 = P.ngPlus(d.normal, 2);
  assert.equal(n0.foeHp, 1); assert.equal(n0.eliteChance, 0); assert.equal(n0.remix, false);
  assert.ok(n1.foeHp > n0.foeHp && n2.foeHp > n1.foeHp && n1.eliteChance > 0 && n1.remix === true, 'NG+ changes play');
});

test('Pacing::test_foe_budget', () => {
  for (const r of P.REST_AREAS) assert.equal(P.foeBudget(r, 'hard', 2), 0, 'rest areas stay safe');
  for (const id of AREA_IDS) {
    const s = P.foeBudget(id, 'story'), n = P.foeBudget(id, 'normal'), h = P.foeBudget(id, 'hard');
    assert.ok(Number.isInteger(n) && s <= n && n <= h, id);
    assert.ok(P.foeBudget(id, 'normal', 1) >= n);
  }
  const sorted = AREA_IDS.slice().sort((a, b) => P.INTENSITY[a] - P.INTENSITY[b]);
  for (let i = 1; i < sorted.length; i++) assert.ok(P.foeBudget(sorted[i], 'normal') >= P.foeBudget(sorted[i - 1], 'normal'), 'budget follows intensity');
});
