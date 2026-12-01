// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-side.test.mjs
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
const BESTIARY = (await import('../src/game/bestiary.ts')).BESTIARY;
const HP = Object.fromEntries(BESTIARY.map((b) => [b.kind, b.hp]));
const SPEAKERS = (await import('../src/game/story.ts')).SPEAKERS;
const PACE = await import('../src/game/pacing.ts');
const SQ = await import('../src/game/sidequests.ts');
const LORE = (await import('../src/game/codex.ts')).LORE;
const SHOPIDS = []; // shop rewards are checked by the wiring bee

test('Side::test_side_quests_data', () => {
  assert.ok(SQ.SIDE_QUESTS.length >= 4);
  const ids = new Set(SQ.SIDE_QUESTS.map((q) => q.id)); assert.equal(ids.size, SQ.SIDE_QUESTS.length);
  const kinds = new Set();
  for (const q of SQ.SIDE_QUESTS) {
    kinds.add(q.kind);
    assert.ok(SPEAKERS[q.giver], q.id + ' giver is a speaker');
    assert.ok(AREA_IDS.includes(q.area), q.id + ' area');
    assert.ok(Number.isInteger(q.count) && q.count >= 1 && q.count <= 30);
    if (q.kind === 'slay') assert.ok(q.target in HP && q.target !== 'boss', q.id + ' slays a real non-boss foe');
    if (q.kind === 'visit') assert.ok(AREA_IDS.includes(q.target), q.id + ' visits a real area');
    if (q.kind === 'collect') assert.equal(q.target, 'lore');
    assert.ok(['slay', 'visit', 'collect', 'arena'].includes(q.kind));
    assert.ok(q.reward.shards >= 0 && (q.reward.shards > 0 || q.reward.lore || q.reward.item), q.id + ' has a reward');
    if (q.reward.lore) assert.ok(LORE.some((p) => p.id === q.reward.lore) === false, 'reward lore is a NEW page id, not a world page');
    for (const k of ['offer', 'progress', 'done']) {
      assert.ok(q.lines[k].length >= 1 && q.lines[k].length <= 4);
      for (const l of q.lines[k]) assert.ok(l.length >= 2 && l.length <= 90, l);
    }
  }
  assert.ok(kinds.size >= 3, 'variety of side quest kinds');
});

test('Side::test_status_machine', () => {
  const q = SQ.SIDE_QUESTS.find((x) => x.kind === 'slay');
  const st = SQ.emptySide();
  assert.deepEqual(st, { accepted: [], done: [], progress: {} });
  assert.equal(SQ.sideStatus(q, st), 'offered');
  const a = SQ.accept(st, q.id);
  assert.equal(SQ.sideStatus(q, a), 'active');
  assert.deepEqual(st.accepted, [], 'pure');
  let s = a;
  for (let i = 0; i < q.count - 1; i++) s = SQ.onEvent(s, { type: 'kill', kind: q.target });
  assert.equal(SQ.sideStatus(q, s), q.count === 1 ? 'ready' : 'active');
  s = SQ.onEvent(s, { type: 'kill', kind: q.target });
  assert.equal(SQ.sideStatus(q, s), 'ready');
  assert.equal(SQ.sideStatus(q, SQ.onEvent(st, { type: 'kill', kind: q.target })), 'offered', 'kills before accepting do not count');
  const r = SQ.turnIn(s, q.id);
  assert.equal(r.ok, true); assert.deepEqual(r.reward, q.reward); assert.equal(SQ.sideStatus(q, r.state), 'done');
  assert.equal(SQ.turnIn(r.state, q.id).ok, false, 'no double reward');
  const v = SQ.SIDE_QUESTS.find((x) => x.kind === 'visit');
  if (v) { const s2 = SQ.onEvent(SQ.accept(st, v.id), { type: 'enter', area: v.target }); assert.equal(SQ.sideStatus(v, s2), 'ready'); }
  assert.deepEqual(SQ.parseSide('garbage'), st);
  assert.deepEqual(SQ.parseSide(JSON.stringify(r.state)), r.state);
});
