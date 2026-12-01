// Approved test (coordinator, modularity slice S2). Run:
//   node --experimental-strip-types --test tests/pk-mod-content.test.mjs
// One validator for every content cross-reference, and an engine-neutral JSON export for ports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const C = await import('../src/core/contentcheck.ts');
const clone = (x) => JSON.parse(JSON.stringify(x));

test('Content::test_bundle_holds_every_table_and_is_json_safe', () => {
  const b = C.buildContentBundle();
  assert.equal(b.schemaVersion, C.CONTENT_SCHEMA_VERSION);
  assert.equal(C.CONTENT_SCHEMA_VERSION, 1);
  for (const k of ['areas', 'quests', 'foes', 'stock', 'merchant', 'sideQuests', 'setPieces', 'speakers', 'relics', 'barkSpots']) {
    assert.ok(k in b, 'bundle has ' + k);
  }
  assert.ok(b.areas.length >= 26 && b.quests.length >= 6 && b.foes.length >= 10);
  assert.deepEqual(clone(b), b, 'bundle survives a JSON round trip unchanged');
  assert.ok(b.areas.find((a) => a.id === 'courtyard'));
  assert.equal(b.merchant.area, 'sanctuary');
});

test('Content::test_shipped_content_is_valid', () => {
  assert.deepEqual(C.validateContent(C.buildContentBundle()), []);
});

test('Content::test_validator_catches_broken_references', () => {
  const base = clone(C.buildContentBundle());
  const cases = [
    [(b) => { b.areas[0].links[0].to = 'nowhere'; }, /link.*nowhere/i],
    [(b) => { b.areas[1].id = b.areas[0].id; }, /duplicate area/i],
    [(b) => { const a = b.areas.find((x) => x.id === b.areas[0].links[0].to); a.links = a.links.filter((l) => l.to !== b.areas[0].id); }, /one-way|reciprocal/i],
    [(b) => { b.quests[0].target = 'atlantis'; }, /quest.*atlantis/i],
    [(b) => { b.sideQuests[0].giver = 'nobody'; }, /giver.*nobody/i],
    [(b) => { b.sideQuests[0].area = 'mars'; }, /side quest.*mars/i],
    [(b) => { b.setPieces[0].area = 'moon'; }, /set piece.*moon/i],
    [(b) => { b.setPieces[0].waves[0].foes[0].kind = 'dragon'; }, /foe.*dragon/i],
    [(b) => { b.stock[1].id = b.stock[0].id; }, /duplicate stock/i],
    [(b) => { b.foes[1].kind = b.foes[0].kind; }, /duplicate foe/i],
    [(b) => { b.merchant.area = 'void'; }, /merchant.*void/i],
    [(b) => { b.barkSpots[0].speaker = 'ghost'; }, /speaker.*ghost/i],
  ];
  for (const [mutate, want] of cases) {
    const b = clone(base); mutate(b);
    const issues = C.validateContent(b);
    assert.ok(issues.some((i) => want.test(i)), 'expected ' + want + ' in ' + JSON.stringify(issues));
  }
});

test('Content::test_export_script_writes_engine_neutral_json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pk-content-'));
  try {
    const out = join(dir, 'content.json');
    execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', new URL('../scripts/export-content.mjs', import.meta.url).pathname, out], { stdio: 'pipe', timeout: 60000 });
    const j = JSON.parse(readFileSync(out, 'utf8'));
    assert.deepEqual(j, clone(C.buildContentBundle()));
    assert.doesNotMatch(readFileSync(out, 'utf8'), /res:\/\/|Assets\/|\.tres|THREE\./, 'no engine paths in content');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
