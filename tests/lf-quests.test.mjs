// Approved test (coordinator). Little Fox quest chain + pathfinding. Run:
//   node --experimental-strip-types --test tests/lf-quests.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const Q = await import('../src/game/quests.ts');
const N = await import('../src/game/nav.ts');
const Z = await import('../src/game/zones.ts');
const ORDER = ['pounce', 'burrow', 'sight', 'glide'];
const ids = new Set(Z.ZONES.map((z) => z.id));
const inside = (p, r) => p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;

test('Quests::test_chain_shape', () => {
  const steps = Q.QUESTS;
  assert.ok(steps.length >= 8, 'at least 8 steps');
  assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
  for (const s of steps) {
    assert.ok(ids.has(s.zone), `${s.id} zone ${s.zone}`);
    assert.ok(typeof s.title === 'string' && s.title.length >= 4 && typeof s.hint === 'string' && s.hint.length >= 10, `${s.id} copy`);
    assert.ok(Number.isFinite(s.target.x) && Number.isFinite(s.target.z));
    assert.ok(inside(s.target, Z.ZONES.find((z) => z.id === s.zone).rect), `${s.id} target inside its zone`);
  }
  const grants = steps.filter((s) => s.grants).map((s) => s.grants);
  assert.deepEqual(grants, ORDER, 'abilities are granted once each, in gate order');
  const last = steps.slice(-2).map((s) => s.kind);
  assert.ok(last.includes('boss'), 'the chain ends on the boss beats');
  assert.ok(steps.filter((s) => s.kind === 'boss').length >= 2, 'Keeper and the final boss');
  assert.ok(steps.findIndex((s) => s.kind === 'boss') > steps.findIndex((s) => s.grants === 'glide') || steps.filter((s) => s.kind === 'boss').some((s) => steps.indexOf(s) > steps.findIndex((x) => x.grants === 'sight')), 'boss beats come after the abilities they need');
});

test('Quests::test_each_step_reachable_in_order', () => {
  const have = [];
  for (const s of Q.QUESTS) {
    assert.ok(Z.reachableZones(have).includes(s.zone), `${s.id} (${s.zone}) needs only abilities granted before it; have [${have}]`);
    assert.ok(N.zoneRoute('court', s.zone, have), `${s.id}: a zone route exists from the courtyard with [${have}]`);
    if (s.grants) have.push(s.grants);
  }
  assert.deepEqual(Q.validateQuests(), [], 'the module validates itself against the zone data');
});

test('Quests::test_progress_helpers', () => {
  assert.equal(Q.currentStep(0).id, Q.QUESTS[0].id);
  assert.equal(Q.currentStep(Q.QUESTS.length), null, 'done after the last step');
  assert.equal(Q.clampStep(-3), 0);
  assert.equal(Q.clampStep(999), Q.QUESTS.length);
  assert.equal(Q.clampStep(Number.NaN), 0);
});

test('Nav::test_grid_shortest_path', () => {
  const g = N.makeGrid(10, 8);
  const p = N.findPath(g, { c: 0, r: 0 }, { c: 9, r: 7 });
  assert.ok(p && p[0].c === 0 && p[0].r === 0 && p.at(-1).c === 9 && p.at(-1).r === 7);
  assert.equal(p.length, 10, '8-way moves: max(dc,dr)+1 cells on an open grid');
  for (let r = 0; r < 7; r += 1) N.setBlocked(g, 5, r, true);
  const q = N.findPath(g, { c: 0, r: 0 }, { c: 9, r: 0 });
  assert.ok(q, 'goes around the wall');
  assert.ok(q.some((cell) => cell.c === 5 && cell.r === 7), 'through the only gap');
  for (const cell of q) assert.ok(!N.isBlocked(g, cell.c, cell.r));
  for (let i = 1; i < q.length; i += 1) {
    const dc = Math.abs(q[i].c - q[i - 1].c), dr = Math.abs(q[i].r - q[i - 1].r);
    assert.ok(dc <= 1 && dr <= 1 && dc + dr > 0, 'steps are neighbours');
    if (dc === 1 && dr === 1) assert.ok(!N.isBlocked(g, q[i - 1].c, q[i].r) && !N.isBlocked(g, q[i].c, q[i - 1].r), 'no corner cutting');
  }
  N.setBlocked(g, 5, 7, true);
  assert.equal(N.findPath(g, { c: 0, r: 0 }, { c: 9, r: 0 }), null, 'sealed off');
  assert.equal(N.findPath(g, { c: 0, r: 0 }, { c: 5, r: 3 }), null, 'blocked goal');
});

test('Nav::test_grid_from_walls_and_waypoint', () => {
  const g = N.gridFromWalls([{ minX: 4, maxX: 6, minZ: -10, maxZ: 6 }], { originX: -10, originZ: -10, cell: 2, cols: 10, rows: 10, pad: 0 });
  assert.ok(N.isBlocked(g, 7, 0) && N.isBlocked(g, 7, 7) && !N.isBlocked(g, 7, 9));
  const w = N.nextWaypoint(g, { x: -9, z: -9 }, { x: 9, z: -9 }, { originX: -10, originZ: -10, cell: 2 });
  assert.ok(w && Number.isFinite(w.x) && Number.isFinite(w.z), 'a waypoint');
  assert.ok(w.z > -9, 'the first waypoint heads toward the gap, not straight at the wall');
});

test('Nav::test_zone_route_respects_abilities', () => {
  const all = ORDER.slice();
  for (const z of Z.ZONES) assert.ok(N.zoneRoute('court', z.id, all), `${z.id} connected`);
  for (const z of Z.ZONES.filter((x) => x.needs.length > 0)) assert.equal(N.zoneRoute('court', z.id, []), null, `${z.id} gated`);
  const r = N.zoneRoute('court', 'court', []);
  assert.deepEqual(r, ['court']);
});

test('Quests::test_wired_into_game', () => {
  const g = readFileSync(new URL('../src/game/game.ts', import.meta.url), 'utf8');
  for (const s of ['currentStep(', 'nextWaypoint(', 'zoneRoute(']) assert.ok(g.includes(s), `game.ts uses ${s}`);
  const p = readFileSync(new URL('../src/game/progression.ts', import.meta.url), 'utf8');
  assert.ok(/questStep/.test(p), 'quest progress is saved');
  assert.ok(p.includes("'little-fox-neon-v1'"), 'same save key');
  const h = readFileSync(new URL('../src/game/hud.ts', import.meta.url), 'utf8');
  assert.ok(/questToast|toastQuest/.test(h) && /objective/i.test(h), 'tracker + toast');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(/id="quest-tracker"/.test(html) && /id="quest-arrow"/.test(html), 'tracker and arrow elements');
  const input = readFileSync(new URL('../src/input.ts', import.meta.url), 'utf8');
  assert.ok(input.includes('this.stickAimY = right.y;'), 'right-stick fix intact');
});
