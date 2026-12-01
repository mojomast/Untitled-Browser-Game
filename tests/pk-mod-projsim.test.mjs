// Approved test (coordinator, modularity slice S8a). Run:
//   node --experimental-strip-types --test tests/pk-mod-projsim.test.mjs
// Projectile flight, expiry, walls and deflection are pure core rules; the three.js manager only draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const S = await import('../src/core/projectilesim.ts');
const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const opts = (o = {}) => ({ owner: 'enemy', kind: 'firebolt', x: 0, z: 0, dirX: 1, dirZ: 0, speed: 10, damage: 2, ...o });

test('ProjSim::test_make_uses_the_current_defaults', () => {
  const p = S.makeProjectile(7, opts());
  assert.equal(p.id, 7);
  assert.equal(p.y, 0.85);
  assert.equal(p.vx, 10); assert.equal(p.vz, 0);
  assert.equal(p.r, 0.28);
  assert.equal(p.life, 1.8);
  assert.equal(p.pierce, 1);
  assert.equal(p.bounces, 0);
  assert.equal(p.deflected, false);
  assert.ok(p.hitIds instanceof Set && p.hitIds.size === 0);
  assert.ok(!('mesh' in p), 'sim state has no drawable');
  const j = S.makeProjectile(8, opts({ kind: 'javelin', owner: 'player', life: 1, pierce: 3, bounces: 2 }));
  assert.equal(j.r, 0.34); assert.equal(j.life, 1); assert.equal(j.pierce, 3); assert.equal(j.bounces, 2);
});

test('ProjSim::test_step_expires_moves_and_hits_walls', () => {
  const p = S.makeProjectile(1, opts({ life: 0.05 }));
  assert.equal(S.stepProjectile(p, 0.1, []), 'expired', 'life runs out before it moves');
  assert.equal(p.x, 0);
  const q = S.makeProjectile(2, opts());
  assert.equal(S.stepProjectile(q, 0.1, []), 'flying');
  assert.ok(Math.abs(q.x - 1) < 1e-9);
  assert.ok(Math.abs(q.life - 1.7) < 1e-9);
  const w = S.makeProjectile(3, opts());
  assert.equal(S.stepProjectile(w, 0.1, [box(1.1, 3, -1, 1)]), 'wall', 'hit radius is r * 0.65 (0.182): 1 + 0.182 > 1.1');
  const n = S.makeProjectile(4, opts());
  assert.equal(S.stepProjectile(n, 0.1, [box(1.2, 3, -1, 1)]), 'flying', '1 + 0.182 < 1.2');
});

test('ProjSim::test_deflect_matches_the_old_rule', () => {
  const p = S.makeProjectile(1, opts({ speed: 6, damage: 1 }));
  p.hitIds.add(5);
  S.deflectProjectile(p, 0, -1);
  assert.equal(p.owner, 'player');
  assert.equal(p.deflected, true);
  assert.equal(p.vx, 0); assert.equal(p.vz, -13, 'max(13, 6 * 1.65)');
  assert.equal(p.damage, 3, 'max(3, 1 * 2)');
  assert.equal(p.life, 1.6);
  assert.equal(p.hitIds.size, 0);
  const f = S.makeProjectile(2, opts({ speed: 10, damage: 4 }));
  S.deflectProjectile(f, 1, 0);
  assert.ok(Math.abs(f.vx - 16.5) < 1e-9); assert.equal(f.damage, 8);
});

test('ProjSim::test_manager_delegates_rules_to_core', () => {
  const m = src('src/projectiles.ts');
  assert.match(m, /from\s+'\.\/core\/projectilesim(\.ts)?'/);
  for (const fn of ['makeProjectile', 'stepProjectile', 'deflectProjectile']) assert.ok(m.includes(fn + '('), 'manager calls ' + fn);
  assert.doesNotMatch(m, /hitsAny\(/, 'wall test lives in core');
  assert.doesNotMatch(m, /1\.65|life:\s*opts\.life\s*\?\?\s*1\.8/, 'numbers live in core');
  const c = src('src/core/projectilesim.ts');
  assert.doesNotMatch(c, /from\s+['"]three/);
});
