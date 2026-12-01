// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-ends.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const AREAS = (await import('../src/game/zones.ts')).ZONES;
const AREA_IDS = AREAS.map((a) => a.id);
const QUESTS = (await import('../src/game/quests.ts')).QUESTS;
const questArea = (s) => s.zone;
const EDGES = (await import('../src/game/nav.ts')).ZONE_LINKS.map((l) => [l.a, l.b]);
const nbrs = (id) => EDGES.filter((e) => e[0] === id || e[1] === id).map((e) => (e[0] === id ? e[1] : e[0]));
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const A = await import('../src/game/achievements.ts');

test('Ends::test_stats_and_time', () => {
  const s = A.emptyStats();
  for (const k of ['time', 'deaths', 'kills', 'lore', 'secrets', 'maxCombo', 'cycle']) assert.equal(s[k], 0, k);
  assert.equal(s.bossDown, false); assert.equal(s.difficulty, 'normal');
  assert.deepEqual(s.killsByKind, {});
  assert.deepEqual([0, 65, 600, 3725].map(A.formatTime), ['0:00', '1:05', '10:00', '1:02:05']);
  const rows = A.statsRows({ ...s, time: 65, kills: 12 });
  assert.ok(rows.length >= 6);
  for (const r of rows) assert.ok(Array.isArray(r) && r.length === 2 && typeof r[0] === 'string' && typeof r[1] === 'string');
  assert.ok(rows.some((r) => r[1] === '1:05'));
});

test('Ends::test_achievements_are_earned', () => {
  assert.ok(A.ACHIEVEMENTS.length >= 12);
  const ids = new Set(A.ACHIEVEMENTS.map((a) => a.id));
  assert.equal(ids.size, A.ACHIEVEMENTS.length);
  for (const a of A.ACHIEVEMENTS) { assert.ok(a.title.length <= 28 && a.desc.length <= 80 && typeof a.check === 'function'); }
  const e = A.emptyStats();
  assert.deepEqual(A.evaluate(e, []), [], 'nothing for starting the game');
  const beat = A.evaluate({ ...e, bossDown: true, deaths: 3 }, []);
  assert.ok(beat.length >= 1, 'finishing earns something');
  assert.ok(A.evaluate({ ...e, bossDown: true, deaths: 0 }, []).length > beat.length, 'deathless run');
  assert.ok(A.evaluate({ ...e, bossDown: true, deaths: 3, difficulty: 'hard' }, []).length > beat.length, 'hard mode');
  assert.ok(A.evaluate({ ...e, bossDown: true, deaths: 3, cycle: 1 }, []).length > beat.length, 'NG+');
  assert.ok(A.evaluate({ ...e, lore: 999, secrets: 999, maxCombo: 999, kills: 9999 }, []).length >= 3, 'side goals');
  assert.deepEqual(A.evaluate({ ...e, bossDown: true, deaths: 3 }, beat), [], 'already unlocked are not repeated');
});

test('Ends::test_rank_and_credits', () => {
  const e = A.emptyStats();
  assert.equal(A.rank(e), 'C');
  assert.equal(A.rank({ ...e, bossDown: true, deaths: 0, time: 900 }), 'S');
  assert.ok(['A', 'B', 'C'].includes(A.rank({ ...e, bossDown: true, deaths: 9, time: 9000 })));
  const txt = JSON.stringify(A.CREDITS);
  assert.ok(A.CREDITS.length >= 5);
  assert.match(txt, /assetrizz/); assert.match(txt, /MIT/); assert.match(txt, /three\.js/);
});

test('Ends::test_end_screens_ui', () => {
  const t = src('src/game/endscreens.ts');
  for (const f of ['showIntro', 'showEnding', 'showCredits', 'showStats', 'showAchievementToast']) assert.match(t, new RegExp('export (async )?function ' + f));
  assert.ok(t.includes('prefers-reduced-motion'));
  assert.ok(!/from '\.\/game/.test(t));
});
