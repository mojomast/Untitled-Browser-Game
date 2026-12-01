// Approved test (coordinator, modularity slice S1). Run:
//   node --experimental-strip-types --test tests/pk-mod-types.test.mjs
// Shared types and input actions move to engine-neutral core modules; old modules re-export them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const B = await import('../scripts/check-boundaries.mjs');
const ROOT = new URL('..', import.meta.url).pathname;

test('Types::test_core_types_module_owns_shared_unions', () => {
  assert.ok(existsSync(new URL('../src/core/types.ts', import.meta.url)), 'src/core/types.ts exists');
  const t = src('src/core/types.ts');
  for (const [name, members] of [
    ['RoomKind', ['courtyard', 'crypt', 'forge', 'puzzle', 'sanctuary', 'elite', 'boss', 'well']],
    ['QualityTier', ['low', 'medium', 'high', 'ultra']],
    ['Grade', ['hd2d', 'pixel', 'crt', 'clean']],
    ['TouchAction', ['attack', 'heavy', 'dodge', 'spin', 'javelin', 'riposte', 'pause']],
  ]) {
    const m = t.match(new RegExp('export type ' + name + '\\s*=([^;]+);'));
    assert.ok(m, 'core/types.ts defines ' + name);
    const got = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    assert.deepEqual(got, members, name + ' keeps the same members in the same order');
  }
  assert.doesNotMatch(t, /from\s+['"]/, 'core/types.ts imports nothing');
});

test('Types::test_core_actions_module_is_pure_and_unchanged', async () => {
  const A = await import('../src/core/actions.ts');
  assert.deepEqual([...A.ACTIONS], ['attack', 'heavy', 'dodge', 'spin', 'javelin', 'swap', 'riposte', 'grapple', 'map', 'pause', 'confirm']);
  assert.equal(A.ACTION_LABEL.swap, 'Swap weapon');
  assert.equal(A.ACTION_LABEL.attack, 'Light attack');
  const d = A.defaultBinds();
  assert.equal(d.keys.attack, 'KeyJ');
  assert.equal(d.keys.dodge, 'Space');
  assert.equal(d.pads.attack, 7);
  assert.equal(d.pads.pause, 9);
  assert.notEqual(A.defaultBinds(), d, 'defaultBinds returns a fresh object');
  assert.equal(typeof A.actionGlyph, 'function', 'actionGlyph lives with the actions');
});

test('Types::test_old_modules_still_export_the_same_names', () => {
  assert.match(src('src/pad.ts'), /export\s*\{[^}]*\bACTIONS\b[^}]*\}\s*from\s*'\.\/core\/actions(\.ts)?'/, 'pad.ts re-exports ACTIONS');
  assert.match(src('src/pad.ts'), /export\s+type\s*\{[^}]*\bAction\b[^}]*\bBinds\b[^}]*\}\s*from\s*'\.\/core\/actions(\.ts)?'|export\s+type\s*\{[^}]*\bBinds\b[^}]*\bAction\b[^}]*\}\s*from\s*'\.\/core\/actions(\.ts)?'/, 'pad.ts re-exports Action and Binds');
  for (const [file, name] of [['src/rooms.ts', 'RoomKind'], ['src/particles.ts', 'QualityTier'], ['src/post.ts', 'Grade'], ['src/input.ts', 'TouchAction']]) {
    assert.match(src(file), new RegExp('export\\s+type\\s*\\{[^}]*\\b' + name + '\\b[^}]*\\}\\s*from\\s*\'\\./core/types(\\.ts)?\''), file + ' re-exports ' + name);
  }
});

test('Types::test_boundary_debt_for_shared_types_is_gone', () => {
  const found = B.scan(ROOT).found.map((v) => v.replace(/ \([^)]*\)$/, ''));
  for (const d of ['region.ts -> rooms.ts', 'meta.ts -> particles.ts', 'hud.ts -> particles.ts', 'hud.ts -> post.ts', 'hud.ts -> pad.ts', 'hud.ts -> input.ts']) {
    assert.ok(!found.includes(d), 'no longer happens: ' + d);
  }
});
