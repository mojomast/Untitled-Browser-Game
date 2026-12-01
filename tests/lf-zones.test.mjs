// Approved test (coordinator). Bigger Little Fox world: zone table + ability gating. Run:
//   node --experimental-strip-types --test tests/lf-zones.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const Z = await import('../src/game/zones.ts');
const M = await import('../src/game/metro.ts');
const OLD = ['court', 'fen', 'root', 'gale', 'gloam', 'boss'];
const ABIL = ['pounce', 'burrow', 'sight', 'glide'];
const byId = new Map(Z.ZONES.map((z) => [z.id, z]));
const fresh = Z.ZONES.filter((z) => !OLD.includes(z.id));
const inside = (p, r) => p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;

test('Zones::test_table', () => {
  assert.ok(Z.ZONES.length >= 10, `only ${Z.ZONES.length} zones`);
  for (const id of OLD) assert.ok(byId.has(id), `zone ${id}`);
  assert.ok(fresh.length >= 4, 'at least 4 new zones');
  assert.equal(new Set(Z.ZONES.map((z) => z.id)).size, Z.ZONES.length);
  const marks = new Set();
  for (const z of Z.ZONES) {
    assert.ok(z.rect.maxX > z.rect.minX && z.rect.maxZ > z.rect.minZ, `${z.id} rect`);
    assert.ok(typeof z.name === 'string' && z.name.length >= 3 && typeof z.landmark === 'string' && z.landmark.length >= 6, `${z.id} copy`);
    assert.ok(!marks.has(z.landmark)); marks.add(z.landmark);
    assert.ok(Array.isArray(z.needs) && z.needs.every((a) => ABIL.includes(a)), `${z.id} needs`);
    const c = { x: (z.rect.minX + z.rect.maxX) / 2, z: (z.rect.minZ + z.rect.maxZ) / 2 };
    assert.equal(Z.zoneAt(c.x, c.z), z.id, `${z.id} centre`);
  }
  for (let i = 0; i < Z.ZONES.length; i += 1) for (let j = i + 1; j < Z.ZONES.length; j += 1) {
    const a = Z.ZONES[i].rect, b = Z.ZONES[j].rect;
    const overlap = a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
    assert.ok(!overlap, `${Z.ZONES[i].id} overlaps ${Z.ZONES[j].id}`);
  }
  assert.equal(Z.zoneAt(9999, 9999), 'wild');
});

test('Zones::test_world_is_much_bigger', () => {
  const minX = Math.min(...Z.ZONES.map((z) => z.rect.minX)), maxX = Math.max(...Z.ZONES.map((z) => z.rect.maxX));
  const minZ = Math.min(...Z.ZONES.map((z) => z.rect.minZ)), maxZ = Math.max(...Z.ZONES.map((z) => z.rect.maxZ));
  assert.ok((maxX - minX) * (maxZ - minZ) >= 4480, 'zone footprint is at least 2x the old 40x56 map');
  assert.ok(M.MAP_COLS * M.MAP_ROWS * M.MAP_CELL * M.MAP_CELL >= 4480, 'map grid grew');
  for (const z of Z.ZONES) for (const [x, zz] of [[z.rect.minX + 0.01, z.rect.minZ + 0.01], [z.rect.maxX - 0.01, z.rect.maxZ - 0.01]]) {
    assert.notEqual(M.cellIndex(x, zz), null, `map covers ${z.id}`);
  }
});

test('Zones::test_gating_has_no_softlock', () => {
  const none = Z.reachableZones([]);
  assert.ok(none.includes('court'));
  for (const z of fresh) assert.ok(!none.includes(z.id), `${z.id} should need an ability`);
  const all = Z.reachableZones(ABIL);
  assert.deepEqual([...all].sort(), Z.ZONES.map((z) => z.id).sort(), 'everything reachable with all four');
  let prev = none;
  for (let i = 1; i <= ABIL.length; i += 1) {
    const cur = Z.reachableZones(ABIL.slice(0, i));
    for (const id of prev) assert.ok(cur.includes(id), 'monotonic');
    prev = cur;
  }
  assert.ok(fresh.filter((z) => z.needs.includes('sight') || z.needs.includes('glide')).length >= 2, 'late wings for backtracking');
  assert.ok(fresh.filter((z) => z.needs.length === 1 && (z.needs[0] === 'pounce' || z.needs[0] === 'burrow')).length >= 1, 'an early new wing too');
});

test('Zones::test_rest_and_secrets', () => {
  assert.ok(M.SHRINES.length >= 8, 'at least 8 shrines');
  assert.ok(fresh.filter((z) => M.SHRINES.some((s) => inside(s, z.rect))).length >= 3, 'new wings get shrines');
  for (const z of fresh) {
    assert.ok(z.secret && inside(z.secret, z.rect), `${z.id} hides a secret inside its rect`);
  }
  for (const s of M.SHRINES) assert.notEqual(Z.zoneAt(s.x, s.z), 'wild', `shrine ${s.id} sits in a zone`);
});
