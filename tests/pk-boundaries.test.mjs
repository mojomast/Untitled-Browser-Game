// Approved test (coordinator, modularity pass). Run:
//   node --experimental-strip-types --test tests/pk-boundaries.test.mjs
// Keeps the layer rules in docs/pixel-knight/MODULARITY.md true: engine-neutral code stays engine-neutral.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const B = await import('../scripts/check-boundaries.mjs');
const ROOT = new URL('..', import.meta.url).pathname;

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pk-bound-'));
  for (const [rel, body] of Object.entries(files)) {
    const p = join(dir, 'src', rel);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, body);
  }
  return dir;
}

test('Boundaries::test_repo_has_no_new_violations', () => {
  const r = B.scan(ROOT);
  assert.deepEqual(r.unclassified, [], 'every src file has a layer');
  assert.deepEqual(r.violations, [], 'no import or API use outside the layer rules');
  assert.deepEqual(r.stale, [], 'fixed debt is removed from DEBT');
});

test('Boundaries::test_core_rejects_three_dom_clock_and_random', () => {
  const dir = fixture({
    'core/a.ts': "import * as THREE from 'three';\nexport const v = new THREE.Vector3();\n",
    'core/b.ts': 'export const w = () => document.body;\n',
    'core/c.ts': 'export const t = () => performance.now();\n',
    'core/d.ts': 'export const r = () => Math.random();\n',
    'content/e.ts': "export const s = () => localStorage.getItem('x');\n",
  });
  try {
    const r = B.scan(dir);
    const v = r.violations.join('\n');
    assert.match(v, /core\/a\.ts imports three/);
    assert.match(v, /core\/b\.ts uses document/);
    assert.match(v, /core\/c\.ts uses performance/);
    assert.match(v, /core\/d\.ts uses Math\.random/);
    assert.match(v, /content\/e\.ts uses localStorage/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Boundaries::test_layer_direction_and_prose_is_ignored', () => {
  const dir = fixture({
    'core/rules.ts': "// the document says window is fine here\nexport const msg = 'open the window';\nimport { x } from '../ui/view.ts';\n",
    'adapters/dom/view.ts': "import { rules } from '../../core/ok.ts';\nexport const x = rules;\n",
    'core/ok.ts': 'export const rules = 1;\n',
    'ui/view.ts': 'export const x = 1;\n',
  });
  try {
    const r = B.scan(dir);
    assert.deepEqual(r.unclassified, ['ui/view.ts']);
    assert.ok(!r.found.some((f) => /uses (document|window)/.test(f)), 'comments and strings do not count');
    const dirDir = fixture({ 'core/x.ts': "import { y } from '../adapters/dom/y.ts';\n", 'adapters/dom/y.ts': 'export const y = 1;\n' });
    try {
      assert.match(B.scan(dirDir).violations.join('\n'), /core\/x\.ts -> adapters\/dom\/y\.ts \(core imports ui\)/);
    } finally { rmSync(dirDir, { recursive: true, force: true }); }
    assert.ok(B.ALLOWED.adapters === undefined && B.ALLOWED.ui.includes('core') && !B.ALLOWED.core.includes('ui'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Boundaries::test_check_runs_in_npm_test', async () => {
  const pkg = JSON.parse((await import('node:fs')).readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts['check:boundaries'] ?? '', /scripts\/check-boundaries\.mjs/);
  assert.match(pkg.scripts.test, /tests\/\*\.test\.mjs/, 'npm test runs this file, so the rules gate every change');
});
