// Approved test (coordinator, modularity slice S4B). Run:
//   node --experimental-strip-types --test tests/pk-mod-content-quests.test.mjs
// The quest chain and story lines move to src/content/ as plain data; the old module re-exports the very same objects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const B = await import('../scripts/check-boundaries.mjs');
const CASES = [["quests.ts", "quest.ts", ["QUESTS"]], ["story.ts", "story.ts", ["SPEAKERS", "SCRIPTS", "AREA_CARDS", "BARKS", "BARK_SPOTS"]]];

test('ContentMove::test_tables_live_in_content_and_old_modules_reexport', async () => {
  for (const [file, oldMod, names] of CASES) {
    const C = await import('../src/content/' + file);
    const O = await import('../src/' + oldMod);
    for (const n of names) {
      assert.ok(C[n] !== undefined, 'content/' + file + ' exports ' + n);
      assert.equal(O[n], C[n], oldMod + ' re-exports the same ' + n);
      assert.deepEqual(JSON.parse(JSON.stringify(C[n])), C[n], n + ' is JSON-safe data');
    }
  }
});

test('ContentMove::test_content_files_are_data_only', () => {
  for (const [file, oldMod, names] of CASES) {
    const code = B.stripCode(src('src/content/' + file));
    assert.doesNotMatch(code, /\bfunction\b|=>|\bclass\b|\bnew\s/, file + ' holds data, not code');
    for (const m of code.matchAll(/(import|export)(\s+type)?\s[^;]*?from\s+['"]([^'"]+)['"]/g)) {
      assert.ok(m[2] || m[3].startsWith('./'), file + ': value imports only from other content files');
    }
    const old = src('src/' + oldMod);
    for (const n of names) assert.doesNotMatch(old, new RegExp('export const ' + n + '\\b'), oldMod + ' no longer defines ' + n);
  }
  assert.deepEqual(B.scan(new URL('..', import.meta.url).pathname).violations, []);
});

test('ContentMove::test_snapshot_unchanged', async () => {
  const SNAP = {"QUESTS":1903,"SPEAKERS":729,"SCRIPTS":4269,"AREA_CARDS":2466,"BARKS":622,"BARK_SPOTS":135};
  for (const [file, , names] of CASES) {
    const C = await import('../src/content/' + file);
    for (const n of names) if (SNAP[n] !== undefined) assert.equal(JSON.stringify(C[n]).length, SNAP[n], n + ' content is byte-for-byte the same size');
  }
});
