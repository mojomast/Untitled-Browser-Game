// Approved test (coordinator). New Little Fox wings: gates, foes and dressing. Run:
//   node --experimental-strip-types --test tests/lf-world.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const Z = await import('../src/game/zones.ts');
const X = await import('../src/game/expansion.ts');
const OLD = ['court', 'fen', 'root', 'gale', 'gloam', 'boss'];
const fresh = Z.ZONES.filter((z) => !OLD.includes(z.id));
const GATE_FOR = { pounce: 'water', burrow: 'soil', sight: 'veil', glide: 'gap' };
const inside = (p, r) => p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
const edgeDist = (p, r) => Math.min(Math.abs(p.x - r.minX), Math.abs(p.x - r.maxX), Math.abs(p.z - r.minZ), Math.abs(p.z - r.maxZ));
const KINDS = new Set(['slime', 'beetle', 'sprite', 'lurker', 'moth', 'snapper', 'wisp', 'keeper', 'thornling', 'mole', 'stag', 'glowcap']);

test('World::test_every_new_wing_is_gated_by_its_ability', () => {
  assert.ok(fresh.length >= 4);
  for (const z of fresh) {
    const gates = X.WING_GATES.filter((g) => g.zone === z.id);
    assert.ok(gates.length >= 1, `${z.id} has a gate`);
    for (const need of z.needs) assert.ok(gates.some((g) => g.kind === GATE_FOR[need]), `${z.id} gate matches ${need}`);
    for (const g of gates) {
      assert.ok(edgeDist(g, z.rect) <= 1.5 || !inside(g, z.rect), `${z.id} gate sits on the wing's edge`);
      assert.ok(g.r > 0.3 && g.r < 4);
    }
  }
});

test('World::test_wings_have_foes_and_set_pieces', () => {
  for (const z of fresh) {
    const foes = X.WING_SPAWNS.filter((s) => inside(s, z.rect));
    assert.ok(foes.length >= 3, `${z.id} has at least 3 foes`);
    for (const f of foes) assert.ok(KINDS.has(f.kind), `known kind ${f.kind}`);
    assert.ok(new Set(foes.map((f) => f.kind)).size >= 2, `${z.id} mixes foe kinds`);
    const pieces = X.WING_SETPIECES.filter((p) => inside(p, z.rect));
    assert.ok(pieces.length >= 1, `${z.id} has a set-piece`);
  }
  const newKinds = new Set(X.WING_SPAWNS.map((s) => s.kind));
  for (const k of ['thornling', 'mole', 'stag', 'glowcap']) assert.ok(newKinds.has(k), `wings use ${k}`);
});

test('World::test_world_builds_the_wings', () => {
  const w = readFileSync(new URL('../src/game/world.ts', import.meta.url), 'utf8');
  for (const s of ['WING_GATES', 'WING_SPAWNS', 'WING_SETPIECES', 'ZONES', 'buildPropLayer(', 'kitFor(', 'scatter(']) assert.ok(w.includes(s), `world.ts uses ${s}`);
});
