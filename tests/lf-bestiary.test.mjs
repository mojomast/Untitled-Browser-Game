// Approved test (coordinator). Pure bestiary table for Little Fox Neon. Run:
//   node --experimental-strip-types --test tests/lf-bestiary.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const OLD = ['slime', 'beetle', 'sprite', 'boss', 'lurker', 'moth', 'snapper', 'wisp', 'keeper'];
const NEW = ['thornling', 'mole', 'stag', 'glowcap'];
const ROLES = new Set(['fodder', 'striker', 'ranged', 'tank', 'support', 'elite', 'boss']);
const mod = await import('../src/game/bestiary.ts');

test('Bestiary::test_covers_every_kind', () => {
  const kinds = mod.BESTIARY.map((s) => s.kind);
  for (const k of [...OLD, ...NEW]) assert.ok(kinds.includes(k), `missing ${k}`);
  assert.equal(new Set(kinds).size, kinds.length, 'duplicate kinds');
});

test('Bestiary::test_specs_are_readable', () => {
  const names = new Set();
  for (const s of mod.BESTIARY) {
    assert.ok(s.teleSeconds >= 0.3 && s.teleSeconds <= 1.6, `${s.kind} tele ${s.teleSeconds}`);
    assert.ok(s.hp >= 1 && s.radius > 0.15 && s.radius < 2 && s.poise >= 1, `${s.kind} stats`);
    assert.ok(ROLES.has(s.role), `${s.kind} role ${s.role}`);
    assert.ok(typeof s.counter === 'string' && s.counter.length >= 12, `${s.kind} counter`);
    assert.ok(Number.isInteger(s.tint) && s.tint >= 0 && s.tint <= 0xffffff, `${s.kind} tint`);
    assert.ok(!names.has(s.name), `duplicate name ${s.name}`);
    names.add(s.name);
  }
});

test('Bestiary::test_new_foes_are_distinct', () => {
  const specs = NEW.map((k) => mod.foeSpec(k));
  assert.equal(new Set(specs.map((s) => s.counter)).size, NEW.length, 'counters must differ');
  assert.ok(new Set(specs.map((s) => s.role)).size >= 3, 'new foes need at least 3 different roles');
  assert.equal(mod.foeSpec('glowcap').role, 'support');
  assert.equal(mod.foeSpec('thornling').role, 'ranged');
  assert.ok(mod.foeSpec('stag').teleSeconds >= 0.6, 'the stag charge needs a strong tell');
});

test('Bestiary::test_foe_spec_throws_on_unknown', () => {
  assert.throws(() => mod.foeSpec('not-a-foe'));
});

test('Bestiary::test_enemies_module_knows_new_kinds', () => {
  const src = readFileSync(new URL('../src/game/enemies.ts', import.meta.url), 'utf8');
  const at = src.indexOf('export type EnemyKind');
  const union = src.slice(at, src.indexOf(';', at));
  for (const k of NEW) assert.ok(union.includes(`'${k}'`), `EnemyKind lacks ${k}`);
  const foes = readFileSync(new URL('../src/game/foes2.ts', import.meta.url), 'utf8');
  for (const k of NEW) assert.ok(foes.includes(`'${k}'`), `foes2.ts lacks ${k}`);
  assert.ok(/export function spawnThornling\b/.test(foes) && /export function spawnMole\b/.test(foes) && /export function spawnStag\b/.test(foes) && /export function spawnGlowcap\b/.test(foes));
  const world = readFileSync(new URL('../src/game/world.ts', import.meta.url), 'utf8');
  for (const k of NEW) assert.ok(world.includes(`kind: '${k}'`), `world.ts never places ${k}`);
  const game = readFileSync(new URL('../src/game/game.ts', import.meta.url), 'utf8');
  for (const f of ['spawnThornling', 'spawnMole', 'spawnStag', 'spawnGlowcap']) assert.ok(game.includes(f), `game.ts never calls ${f}`);
});
