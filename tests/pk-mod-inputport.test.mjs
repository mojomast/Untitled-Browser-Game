// Approved test (coordinator, modularity slice S7b). Run:
//   node --experimental-strip-types --test tests/pk-mod-inputport.test.mjs
// The game reads input through an engine-neutral InputSource port; a null source runs headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const P = await import('../src/ports/input.ts');
const USED = [...new Set([...src('src/game.ts').matchAll(/\binput\.([a-zA-Z]+)\b/g)].map((m) => m[1]))].sort();

test('InputPort::test_port_lists_every_member_the_game_uses', () => {
  assert.ok(USED.length >= 20, 'game.ts reads input');
  const port = src('src/ports/input.ts');
  assert.match(port, /export (interface|type) InputSource\b/);
  assert.match(port, /export type Buttons\b/, 'the edge record type lives in the port');
  for (const m of USED) assert.match(port, new RegExp('\\b' + m + '\\b'), 'InputSource declares ' + m);
  assert.doesNotMatch(port, /from\s+['"](three|\.\.\/input|\.\/input|\.\.\/pad)/, 'port does not depend on an implementation');
});

test('InputPort::test_null_source_is_idle', () => {
  const s = P.createNullInput();
  const e = s.edges();
  assert.ok(Object.keys(e).length >= 15);
  assert.ok(Object.values(e).every((v) => v === false), 'no buttons pressed');
  assert.equal(s.actionDown('attack'), false);
  assert.doesNotThrow(() => { s.endFrame(); s.clearHeld(); });
  for (const m of USED) assert.ok(m in s, 'null source has ' + m);
});

test('InputPort::test_browser_input_implements_the_port', () => {
  const a = src('src/input.ts');
  assert.match(a, /class Input\s+implements\s+InputSource\b/);
  assert.match(a, /export\s+type\s*\{[^}]*\bButtons\b[^}]*\}\s*from\s*'\.\/ports\/input(\.ts)?'/, 'input.ts re-exports Buttons');
});
