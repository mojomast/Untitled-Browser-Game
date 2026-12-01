// Approved test (coordinator, modularity docs sync). Run:
//   node --experimental-strip-types --test tests/pk-mod-docs.test.mjs
// The contributor docs describe the layered layout: every src file is on the codemap, recipes point at src/content.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const doc = (p) => readFileSync(join(ROOT, p), 'utf8');
const walk = (d) => readdirSync(d).flatMap((n) => statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]);

test('Docs::test_codemap_cites_every_source_file', () => {
  const arch = doc('docs/pixel-knight/ARCHITECTURE.md');
  const files = walk(join(ROOT, 'src')).filter((p) => p.endsWith('.ts')).map((p) => relative(ROOT, p).split('\\').join('/'));
  const missing = files.filter((f) => !arch.includes('`' + f + '`'));
  assert.deepEqual(missing, [], 'ARCHITECTURE.md cites each src file in code formatting');
  for (const layer of ['core', 'content', 'ports', 'render', 'platform', 'ui', 'mixed', 'app']) assert.match(arch, new RegExp('\\b' + layer + '\\b'), 'codemap names layer ' + layer);
  assert.match(arch, /MODULARITY\.md/);
});

test('Docs::test_howto_recipes_point_at_content_and_ports', () => {
  const h = doc('docs/pixel-knight/HOWTO.md');
  for (const p of ['src/content/areas.ts', 'src/content/foes.ts', 'src/content/quests.ts', 'src/content/shop.ts', 'src/content/sidequests.ts', 'src/content/setpieces.ts', 'src/content/relics.ts', 'src/content/story.ts', 'src/ports/storage.ts', 'scripts/export-content.mjs']) {
    assert.ok(h.includes('`' + p + '`'), 'HOWTO cites ' + p);
  }
  assert.match(h, /npm run check:boundaries/);
  assert.match(h, /tests\/pk-mod-content\.test\.mjs|validateContent/);
});

test('Docs::test_layering_adr_and_agent_rules', () => {
  const dir = join(ROOT, 'docs/pixel-knight/adr');
  const adr = readdirSync(dir).find((n) => /^0006-.*\.md$/.test(n));
  assert.ok(adr, 'ADR 0006 records the layered layout');
  const a = doc('docs/pixel-knight/adr/' + adr);
  assert.match(a, /MODULARITY\.md/); assert.match(a, /check-boundaries/);
  assert.match(a, /## (Context|Decision|Consequences)/);
  assert.match(doc('docs/pixel-knight/README.md'), new RegExp(adr.replace('.', '\\.')));
  assert.match(doc('docs/pixel-knight/GLOSSARY.md'), /\bport\b/i);
  assert.match(doc('docs/pixel-knight/GLOSSARY.md'), /\badapter\b/i);
  assert.match(doc('AGENTS.md'), /src\/content/);
});

test('Docs::test_links_resolve', () => {
  assert.ok(existsSync(join(ROOT, 'docs/pixel-knight/check-links.mjs')));
  const out = execFileSync(process.execPath, [join(ROOT, 'docs/pixel-knight/check-links.mjs')], { encoding: 'utf8', timeout: 60000 });
  assert.match(out, /check-links: ok/);
});
