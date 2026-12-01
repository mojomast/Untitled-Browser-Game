// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/pk-codex.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const AREAS = (await import('../src/region.ts')).AREAS;
const AREA_IDS = AREAS.map((a) => a.id);
const QUESTS = (await import('../src/quest.ts')).QUESTS;
const questArea = (s) => s.target;
const EDGES = AREAS.flatMap((a) => a.links.map((l) => [a.id, l.to]));
const nbrs = (id) => EDGES.filter((e) => e[0] === id || e[1] === id).map((e) => (e[0] === id ? e[1] : e[0]));
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const C = await import('../src/codex.ts');
const BESTIARY = (await import('../src/bestiary.ts')).BESTIARY;

test('Codex::test_lore_pages', () => {
  assert.ok(C.LORE.length >= 14, 'enough lore pages');
  const ids = new Set();
  const areas = new Set();
  for (const p of C.LORE) {
    assert.ok(!ids.has(p.id), 'unique id ' + p.id); ids.add(p.id);
    assert.ok(AREA_IDS.includes(p.area), 'lore area exists: ' + p.area);
    areas.add(p.area);
    assert.ok(p.title.length >= 3 && p.title.length <= 32);
    assert.ok(p.body.length >= 40 && p.body.length <= 360, p.id + ' body 40..360');
    assert.ok(Math.abs(p.dx) <= 0.85 && Math.abs(p.dz) <= 0.85, 'dx/dz are fractions of the room half-extent');
  }
  assert.ok(areas.size >= 12, 'lore spread over the world');
});

test('Codex::test_journal_covers_bestiary', () => {
  assert.deepEqual(Object.keys(C.JOURNAL).sort(), BESTIARY.map((b) => b.kind).sort());
  for (const [k, e] of Object.entries(C.JOURNAL)) {
    assert.equal(e.notes.length, 3, k);
    for (const n of e.notes) assert.ok(n.length >= 20 && n.length <= 200, k + ' note length');
  }
  assert.deepEqual(C.JOURNAL_TIERS, [1, 4, 10]);
  assert.deepEqual([0, 1, 3, 4, 9, 10, 50].map((n) => C.journalTier(n)), [0, 1, 1, 2, 2, 3, 3]);
});

test('Codex::test_completion_percent', () => {
  const totals = { areas: AREA_IDS.length, secrets: 5, upgrades: 4 };
  const empty = { lore: [], kills: {}, areas: [], secrets: [], upgrades: [] };
  assert.equal(C.completion(empty, totals), 0);
  const kills = Object.fromEntries(BESTIARY.map((b) => [b.kind, 1]));
  const full = { lore: C.LORE.map((p) => p.id), kills, areas: AREA_IDS.slice(), secrets: ['a', 'b', 'c', 'd', 'e'], upgrades: ['1', '2', '3', '4'] };
  assert.equal(C.completion(full, totals), 100);
  assert.ok(C.completion({ ...full, lore: full.lore.slice(1) }, totals) < 100, 'one missing page is not 100%');
  const p1 = C.completion({ ...empty, areas: [AREA_IDS[0]] }, totals);
  const p2 = C.completion({ ...empty, areas: [AREA_IDS[0]], lore: [C.LORE[0].id] }, totals);
  assert.ok(Number.isInteger(p1) && p2 >= p1 && p2 > 0);
  assert.equal(C.completion({ ...full, lore: [...full.lore, 'bogus', full.lore[0]] }, totals), 100, 'unknown/duplicate ids do not overflow');
});

test('Codex::test_journal_panel_ui', () => {
  const t = src('src/journal.ts');
  assert.match(t, /export class JournalPanel/);
  for (const m of ['open(', 'close(', 'toggle(', 'isOpen(', 'dispose(']) assert.ok(t.includes(m), 'JournalPanel.' + m);
  for (const tab of ['Lore', 'Bestiary', 'Stats']) assert.ok(t.includes(tab), 'tab ' + tab);
  assert.ok(!/from '\.\/game/.test(t));
});
