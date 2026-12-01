// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-map.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const AREAS = (await import('../src/game/zones.ts')).ZONES;
const AREA_IDS = AREAS.map((a) => a.id);
const QUESTS = (await import('../src/game/quests.ts')).QUESTS;
const questArea = (s) => s.zone;
const EDGES = (await import('../src/game/nav.ts')).ZONE_LINKS.map((l) => [l.a, l.b]);
const nbrs = (id) => EDGES.filter((e) => e[0] === id || e[1] === id).map((e) => (e[0] === id ? e[1] : e[0]));
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MF = await import('../src/game/mapfog.ts');
const TR = await import('../src/game/travel.ts');
const PACE = await import('../src/game/pacing.ts');

test('Map::test_fog_grid', () => {
  const f = new MF.FogGrid(-10, 10, -10, 10, 1);
  assert.equal(f.explored(), 0);
  assert.equal(f.isRevealed(0, 0), false);
  f.reveal(0, 0, 3);
  assert.equal(f.isRevealed(0, 0), true); assert.equal(f.isRevealed(2, 0), true); assert.equal(f.isRevealed(8, 8), false);
  f.reveal(999, 999, 5); f.reveal(-10, -10, 0.5);
  const e = f.explored(); assert.ok(e > 0 && e < 0.2);
  const g = MF.FogGrid.parse(f.serialize(), -10, 10, -10, 10, 1);
  assert.equal(g.explored(), e); assert.equal(g.isRevealed(2, 0), true);
  assert.equal(MF.FogGrid.parse('garbage', -10, 10, -10, 10, 1).explored(), 0, 'tolerant parse');
  assert.ok(f.serialize().length < 200, 'compact serialisation (RLE or bitset)');
  f.reveal(0, 0, 100); assert.equal(f.explored(), 1);
});

test('Map::test_markers', () => {
  const m = new MF.MarkerSet();
  const a = m.add('custom', 1, 2, 'Here');
  assert.equal(m.list().length, 1); assert.deepEqual(m.list()[0], { id: a, kind: 'custom', x: 1, z: 2, label: 'Here' });
  for (const k of ['quest', 'shop', 'rest', 'travel', 'lore', 'danger']) m.add(k, 0, 0, k);
  for (let i = 0; i < 20; i++) m.add('custom', i, i, 'c' + i);
  assert.ok(m.list().filter((x) => x.kind === 'custom').length <= 12, 'custom pins capped');
  assert.equal(m.remove(a), true); assert.equal(m.remove(a), false);
  assert.equal(m.add('bogus', 0, 0, 'x'), null);
  const n = MF.MarkerSet.parse(m.serialize()); assert.deepEqual(n.list(), m.list());
  assert.equal(typeof MF.MARKER_ICONS.shop, 'string');
});

test('Map::test_layout_avoids_hud', () => {
  const view = { x: 0, y: 0, w: 1280, h: 720 };
  const hud = [{ x: 0, y: 0, w: 1280, h: 90 }, { x: 960, y: 90, w: 320, h: 200 }, { x: 0, y: 620, w: 400, h: 100 }];
  const r = MF.layoutMap(view, hud, 0.8);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.ok(r.w >= 300 && r.h >= 200, 'still big');
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1280 && r.y + r.h <= 720, 'inside the view');
  for (const h of hud) assert.ok(!hit(r, h), 'does not draw under the HUD');
  const small = MF.layoutMap({ x: 0, y: 0, w: 400, h: 300 }, [], 0.8);
  assert.ok(small.w <= 400 * 0.8 + 1 && small.h <= 300 * 0.8 + 1);
});

test('Map::test_fast_travel_network', () => {
  assert.ok(TR.TRAVEL_NODES.length >= 3);
  const ids = new Set();
  for (const n of TR.TRAVEL_NODES) {
    assert.ok(!ids.has(n.id)); ids.add(n.id);
    assert.ok(AREA_IDS.includes(n.area), n.id + ' area');
    assert.ok(PACE.REST_AREAS.includes(n.area) || (n.shrine === true), 'nodes sit in safe places');
    assert.ok(n.name.length <= 28);
  }
  const [a, b] = TR.TRAVEL_NODES;
  assert.deepEqual(TR.unlockedNodes([]), []);
  assert.deepEqual(TR.unlockedNodes([a.area]).map((n) => n.id), [a.id]);
  const visited = [a.area, b.area];
  assert.equal(TR.canTravel(a.id, b.id, visited, false).ok, true);
  assert.equal(TR.canTravel(a.id, b.id, visited, true).reason, 'combat');
  assert.equal(TR.canTravel(a.id, a.id, visited, false).reason, 'same');
  assert.equal(TR.canTravel(a.id, b.id, [a.area], false).reason, 'locked');
  assert.equal(TR.canTravel('x', b.id, visited, false).reason, 'unknown');
});

test('Map::test_minimap_ui', () => {
  const t = src('src/game/minimap.ts');
  assert.match(t, /export class Minimap/);
  for (const m of ['draw(', 'setMarkers(', 'resize(', 'dispose(']) assert.ok(t.includes(m));
  assert.ok(t.includes('getContext'), 'canvas renderer');
  assert.ok(!/from '\.\/game/.test(t));
});
