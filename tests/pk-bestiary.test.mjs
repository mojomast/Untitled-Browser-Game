// Approved test (coordinator). Pure bestiary table for Pixel Knight Neon. Run:
//   node --experimental-strip-types --test tests/pk-bestiary.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const OLD = ['beetle', 'skeleton', 'wisp', 'golem', 'boss', 'shade', 'moth', 'bulwark', 'lancer', 'chanter', 'seneschal'];
const NEW = ['hexer', 'gargoyle', 'mite', 'sentinel'];
const OLD_HP = { beetle: 5, skeleton: 3, wisp: 3, golem: 8, boss: 18, shade: 4, moth: 3, bulwark: 7, lancer: 4, chanter: 4, seneschal: 16 };
const ROLES = new Set(['fodder', 'striker', 'ranged', 'tank', 'support', 'elite', 'boss']);

const mod = await import('../src/bestiary.ts');

test('Bestiary::test_covers_every_kind', () => {
  const kinds = mod.BESTIARY.map((s) => s.kind);
  for (const k of [...OLD, ...NEW]) assert.ok(kinds.includes(k), `missing ${k}`);
  assert.equal(new Set(kinds).size, kinds.length, 'duplicate kinds');
});

test('Bestiary::test_existing_stats_unchanged', () => {
  for (const k of OLD) assert.equal(mod.foeSpec(k).hp, OLD_HP[k], `hp for ${k}`);
});

test('Bestiary::test_specs_are_readable', () => {
  const names = new Set();
  for (const s of mod.BESTIARY) {
    assert.ok(s.teleSeconds >= 0.3 && s.teleSeconds <= 1.6, `${s.kind} tele ${s.teleSeconds}`);
    assert.ok(s.hp >= 1 && s.radius > 0.2 && s.radius < 1.5 && s.poise >= 1, `${s.kind} stats`);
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
  assert.equal(mod.foeSpec('mite').role, 'fodder');
  assert.ok(mod.foeSpec('mite').hp <= 2, 'mites die fast');
  assert.ok(mod.foeSpec('gargoyle').teleSeconds >= 0.7, 'the gargoyle dive needs a strong tell');
});

test('Bestiary::test_foe_spec_throws_on_unknown', () => {
  assert.throws(() => mod.foeSpec('not-a-foe'));
});

test('Bestiary::test_enemy_module_knows_new_kinds', () => {
  const src = readFileSync(new URL('../src/enemy.ts', import.meta.url), 'utf8');
  const union = src.slice(src.indexOf('export type EnemyKind'), src.indexOf(';', src.indexOf('export type EnemyKind')));
  for (const k of NEW) assert.ok(union.includes(`'${k}'`), `EnemyKind lacks ${k}`);
  const rooms = readFileSync(new URL('../src/rooms.ts', import.meta.url), 'utf8');
  for (const k of NEW) assert.ok(rooms.includes(`'${k}'`), `rooms.ts never spawns ${k}`);
  const models = readFileSync(new URL('../src/foemodels.ts', import.meta.url), 'utf8');
  for (const k of NEW) assert.ok(models.includes(`'${k}'`) || models.includes(`${k}:`), `foemodels.ts has no model for ${k}`);
});
