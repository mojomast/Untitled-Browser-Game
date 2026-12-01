// Approved test (coordinator). Seeded prop scatter for Little Fox Neon. Run:
//   node --experimental-strip-types --test tests/lf-scatter.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { scatter, KITS, kitFor } = await import('../src/game/scatter.ts');
const bounds = { minX: -14, maxX: 14, minZ: -12, maxZ: 12 };
const keepOut = [{ minX: -2, maxX: 2, minZ: -13, maxZ: 13 }, { minX: -15, maxX: 15, minZ: -1.5, maxZ: 1.5 }];
const kinds = [{ kind: 'pillar', count: 8, radius: 0.9 }, { kind: 'rubble', count: 20, radius: 0.4 }, { kind: 'banner', count: 4, radius: 0.5 }];

function circleHitsRect(p, r, b) {
  const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
  return (p.x - cx) ** 2 + (p.z - cz) ** 2 < r * r;
}

test('Scatter::test_deterministic', () => {
  const a = scatter({ bounds, keepOut, kinds, seed: 42 });
  const b = scatter({ bounds, keepOut, kinds, seed: 42 });
  assert.deepEqual(a, b);
  const c = scatter({ bounds, keepOut, kinds, seed: 43 });
  assert.notDeepEqual(a, c);
});

test('Scatter::test_respects_bounds_keepout_and_spacing', () => {
  const out = scatter({ bounds, keepOut, kinds, seed: 7 });
  const rad = Object.fromEntries(kinds.map((k) => [k.kind, k.radius]));
  for (const p of out) {
    const r = rad[p.kind];
    assert.ok(r, `unknown kind ${p.kind}`);
    assert.ok(p.x - r >= bounds.minX - 1e-9 && p.x + r <= bounds.maxX + 1e-9 && p.z - r >= bounds.minZ - 1e-9 && p.z + r <= bounds.maxZ + 1e-9, 'inside bounds');
    for (const k of keepOut) assert.ok(!circleHitsRect(p, r, k), 'clear of keep-out');
    assert.ok(Number.isFinite(p.rot) && p.scale >= 0.5 && p.scale <= 1.6);
  }
  for (let i = 0; i < out.length; i += 1) {
    for (let j = i + 1; j < out.length; j += 1) {
      const d = Math.hypot(out[i].x - out[j].x, out[i].z - out[j].z);
      assert.ok(d >= rad[out[i].kind] + rad[out[j].kind] - 1e-9, 'props do not overlap');
    }
  }
});

test('Scatter::test_fills_most_of_request_when_roomy', () => {
  const out = scatter({ bounds, keepOut, kinds, seed: 11 });
  for (const k of kinds) {
    const n = out.filter((p) => p.kind === k.kind).length;
    assert.ok(n <= k.count, 'never over the request');
    assert.ok(n >= Math.ceil(k.count * 0.7), `${k.kind}: placed ${n}/${k.count}`);
  }
});

test('Scatter::test_gives_up_when_full', () => {
  const tiny = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  const out = scatter({ bounds: tiny, keepOut: [], kinds: [{ kind: 'pillar', count: 50, radius: 0.9 }], seed: 3 });
  assert.ok(out.length <= 1, 'cannot fit many');
});

test('Scatter::test_kits_cover_room_kinds', () => {
  for (const kind of ['court', 'meadow', 'fen', 'root', 'gale', 'gloam', 'keeper', 'boss']) {
    const kit = kitFor(kind);
    assert.ok(kit.length >= 3, `${kind} kit has at least 3 prop kinds`);
    for (const k of kit) assert.ok(k.count >= 1 && k.radius > 0 && typeof k.kind === 'string');
  }
  assert.ok(Object.keys(KITS).length >= 8);
  const pk = readFileSync(new URL('../src/render/propkit.ts', import.meta.url), 'utf8');
  assert.ok(pk.includes('InstancedMesh'), 'propkit draws with InstancedMesh');
  const allKinds = new Set(Object.values(KITS).flat().map((k) => k.kind));
  for (const k of allKinds) assert.ok(pk.includes(`'${k}'`) || pk.includes(`${k}:`), `propkit has no builder for ${k}`);
});
