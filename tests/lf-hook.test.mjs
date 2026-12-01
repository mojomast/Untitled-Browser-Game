// Approved test (coordinator, wave 2 wiring). Run:
//   node --experimental-strip-types --test tests/lf-hook.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const F = await import('../src/game/storyflow.ts');
const QUESTS = (await import('../src/game/quests.ts')).QUESTS;
const ST = await import('../src/game/story.ts');
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ids = QUESTS.map((q) => q.id);

test('Flow::test_save_parse_is_tolerant', () => {
  const e = F.emptySave();
  assert.deepEqual(e, { v: 1, lore: [], kills: {}, areas: [], achievements: [], difficulty: 'normal', cycle: 0, seenIntro: false, textSpeed: 'normal', bestTime: null, finished: 0 });
  assert.equal(F.SAVE_KEY, 'little-fox-neon-codex-v1');
  for (const bad of [null, '', 'nope', '[]', '{"v":2}', '{"v":1,"lore":"x","kills":[1],"difficulty":"insane","cycle":-3,"textSpeed":"warp"}'])
    assert.deepEqual(F.parseSave(bad).v, 1, 'tolerates ' + bad);
  const odd = F.parseSave('{"v":1,"lore":["a",3,"a"],"kills":{"slime":2,"x":"y"},"difficulty":"insane","cycle":-3,"textSpeed":"warp","bestTime":-5}');
  assert.deepEqual(odd.lore, ['a']); assert.deepEqual(odd.kills, { slime: 2 });
  assert.equal(odd.difficulty, 'normal'); assert.equal(odd.cycle, 0); assert.equal(odd.textSpeed, 'normal'); assert.equal(odd.bestTime, null);
  const s = F.addArea(F.addLore(F.addKill(F.addKill(e, 'beetle'), 'beetle'), 'p1'), 'a1');
  assert.equal(s.kills.beetle, 2); assert.deepEqual(s.lore, ['p1']); assert.deepEqual(s.areas, ['a1']);
  assert.deepEqual(F.addLore(s, 'p1').lore, ['p1'], 'dedupe');
  assert.deepEqual(e.kills, {}, 'pure: inputs are not mutated');
  assert.deepEqual(F.parseSave(F.serialize(s)), s, 'round trip');
});

test('Flow::test_quest_beats_line_up_with_story', () => {
  assert.deepEqual(F.questBeats(-1, 0, ids), [ids[0] + ':start']);
  assert.deepEqual(F.questBeats(0, 1, ids), [ids[0] + ':done', ids[1] + ':start']);
  assert.deepEqual(F.questBeats(1, 3, ids), [ids[1] + ':done', ids[2] + ':done', ids[3] + ':start']);
  assert.deepEqual(F.questBeats(ids.length - 1, ids.length, ids), [ids[ids.length - 1] + ':done', 'ending']);
  assert.deepEqual(F.questBeats(2, 2, ids), []);
  for (let i = -1; i < ids.length; i++) for (const k of F.questBeats(i, i + 1, ids)) assert.ok(k in ST.SCRIPTS, 'script exists for ' + k);
});

test('Wire::test_game_uses_story_codex_pacing_and_endings', () => {
  const t = src('src/game/game.ts');
  for (const m of ['story', 'dialogue', 'codex', 'journal', 'pacing', 'achievements', 'endscreens', 'storyflow'])
    assert.match(t, new RegExp("from '\\./" + m + "(\\.ts)?'"), 'game imports ' + m);
  for (const call of ['new DialoguePanel', 'questBeats(', 'showAreaCard(', 'BarkScheduler', 'showBark(', 'new JournalPanel', 'showPickup(', 'completion(',
                      'ngPlus(', 'foeBudget(', 'evaluate(', 'showAchievementToast(', 'showEnding(', 'showCredits(', 'showStats(', 'showIntro(', 'parseSave(', 'serialize('])
    assert.ok(t.includes(call), 'game calls ' + call);
  assert.ok(/localStorage\.setItem\(\s*SAVE_KEY/.test(t) || t.includes('saveCodex(') , 'codex save persisted');
});

test('Wire::test_ui_and_input', () => {
  const html = src('index.html');
  for (const id of ['opt-difficulty', 'opt-textspeed', 'journal-btn']) assert.ok(html.includes('id="' + id + '"'), 'index.html has #' + id);
  for (const d of ['story', 'normal', 'hard']) assert.ok(html.includes('value="' + d + '"'), 'difficulty option ' + d);
  const inp = src('src/input.ts');
  assert.ok(inp.includes('journal'), 'input exposes a journal edge');
  assert.ok(inp.includes('this.stickAimY = right.y'), 'right-stick fix intact');
  const hud = src('src/game/hud.ts');
  assert.ok(hud.length > 0);
});
