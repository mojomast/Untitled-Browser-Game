// Approved test (coordinator). Bigger Pixel Knight region graph. Run:
//   node --experimental-strip-types --test tests/pk-region.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = await import('../src/region.ts');
const byId = new Map(R.AREAS.map((a) => [a.id, a]));
const OLD = ['courtyard', 'cloister', 'forge', 'crypt', 'rookery', 'belfry', 'sanctum', 'sanctuary', 'vault', 'well', 'gauntlet'];

test('Region::test_much_bigger', () => {
  assert.ok(R.AREAS.length >= 20, `only ${R.AREAS.length} areas`);
  for (const id of OLD) assert.ok(byId.has(id), `old area ${id} kept`);
  assert.equal(new Set(R.AREAS.map((a) => a.id)).size, R.AREAS.length);
  assert.equal(new Set(R.AREAS.map((a) => `${a.col},${a.row}`)).size, R.AREAS.length, 'one area per map cell');
  for (const a of R.AREAS) assert.ok(a.col >= 0 && a.col <= 8 && a.row >= 0 && a.row <= 8, `${a.id} on the chart`);
});

test('Region::test_no_softlock', () => {
  assert.deepEqual(R.auditReachability(), []);
  const grants = R.AREAS.filter((a) => a.grant).map((a) => a.grant).sort();
  assert.deepEqual(grants, ['climb', 'grapple', 'phase'], 'same three verbs, each granted once');
  assert.equal(R.AREAS.filter((a) => a.boss).length, 1);
  for (const a of R.AREAS) for (const l of a.links) {
    const b = byId.get(l.to);
    const other = R.opposite(l.dir);
    assert.ok(b.links.some((x) => x.to === a.id && x.dir === other), `${a.id}.${l.dir} has a matching ${b.id}.${other}`);
  }
});

test('Region::test_revisits_pay', () => {
  assert.ok(R.AREAS.filter((a) => a.links.some((l) => l.opens)).length >= 4, 'at least 4 shortcuts that open from the far side');
  assert.ok(R.AREAS.filter((a) => a.secret).length >= 5, 'at least 5 secrets');
  assert.ok(R.AREAS.filter((a) => a.shrine).length >= 4, 'at least 4 shrines');
  assert.ok(R.AREAS.filter((a) => a.miniboss).length >= 2, 'at least 2 minibosses');
  const gatedNew = R.AREAS.filter((a) => !OLD.includes(a.id) && R.AREAS.some((b) => b.links.some((l) => l.to === a.id && ['phase', 'climb', 'grapple'].includes(l.gate))));
  assert.ok(gatedNew.length >= 3, 'new wings sit behind ability gates so backtracking opens them');
});

test('Region::test_pacing_and_landmarks', () => {
  const sizes = new Set(['normal', 'large', 'grand']);
  const marks = new Set();
  for (const a of R.AREAS) {
    assert.ok(sizes.has(a.size), `${a.id} size ${a.size}`);
    assert.ok(typeof a.landmark === 'string' && a.landmark.length >= 6, `${a.id} landmark`);
    assert.ok(!marks.has(a.landmark), `landmark reused: ${a.landmark}`);
    marks.add(a.landmark);
  }
  assert.ok(R.AREAS.filter((a) => a.size !== 'normal').length >= 8, 'at least 8 large/grand areas');
  const near = (id, hops) => {
    let front = new Set([id]); const seen = new Set([id]);
    for (let i = 0; i < hops; i += 1) {
      const next = new Set();
      for (const x of front) for (const l of byId.get(x).links) if (!seen.has(l.to)) { seen.add(l.to); next.add(l.to); }
      front = next;
    }
    return [...seen].some((x) => byId.get(x).shrine || byId.get(x).kind === 'sanctuary');
  };
  for (const a of R.AREAS.filter((x) => x.boss || x.miniboss)) assert.ok(near(a.id, 2), `${a.id}: a rest stop within 2 rooms`);
  const quiet = (a) => a.kind === 'sanctuary' || a.kind === 'puzzle' || a.squad === 'empty' || a.shrine;
  for (const a of R.AREAS.filter((x) => x.kind === 'elite' && !quiet(x))) {
    assert.ok(a.links.some((l) => quiet(byId.get(l.to))) || a.links.length >= 2, `${a.id}: an elite room needs a quiet neighbour`);
  }
});
