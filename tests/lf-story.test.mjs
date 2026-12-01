// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-story.test.mjs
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
const S = await import('../src/game/story.ts');

test('Story::test_speakers_have_portraits', () => {
  const ids = Object.keys(S.SPEAKERS);
  assert.ok(ids.length >= 4, 'at least 4 speakers');
  for (const id of ids) {
    const sp = S.SPEAKERS[id];
    assert.ok(sp.name && sp.name.length <= 28, id + ' name');
    assert.equal(typeof sp.color, 'string');
    assert.ok(/\.png$/.test(sp.portrait), id + ' portrait is a png path');
    assert.ok(!sp.portrait.startsWith('/'), 'portrait path is relative to public/ (base-path safe)');
    assert.ok(existsSync(new URL('../public/' + sp.portrait, import.meta.url)), 'portrait file exists: ' + sp.portrait);
  }
});

test('Story::test_scripts_cover_intro_ending_and_every_quest_step', () => {
  const need = ['intro', 'ending'];
  for (const q of QUESTS) need.push(q.id + ':start', q.id + ':done');
  for (const k of need) assert.ok(Array.isArray(S.SCRIPTS[k]) && S.SCRIPTS[k].length >= 1, 'script ' + k);
  assert.ok(S.SCRIPTS.intro.length >= 3 && S.SCRIPTS.ending.length >= 3, 'intro and ending have 3+ boxes');
  for (const [k, lines] of Object.entries(S.SCRIPTS)) {
    assert.ok(lines.length <= 8, k + ': keep scenes short');
    for (const l of lines) {
      assert.ok(l.speaker in S.SPEAKERS, k + ': unknown speaker ' + l.speaker);
      assert.ok(l.text.length >= 2 && l.text.length <= 90, k + ': one idea per box, <= 90 chars: ' + l.text);
      assert.equal(l.text, l.text.trim());
      assert.notEqual(l.text, l.text.toUpperCase(), 'mixed case');
      if (l.mood !== undefined) assert.ok(['calm', 'happy', 'worried', 'stern', 'sad'].includes(l.mood), 'mood ' + l.mood);
    }
  }
});

test('Story::test_area_cards_for_every_area', () => {
  const title = (id) => AREAS.find((a) => a.id === id).name;
  for (const id of AREA_IDS) {
    const c = S.AREA_CARDS[id];
    assert.ok(c, 'card for ' + id);
    assert.equal(c.title, title(id), 'card title matches the area title');
    assert.ok(c.subtitle.length >= 8 && c.subtitle.length <= 60, id + ' subtitle 8..60 chars');
  }
});

test('Story::test_typewriter_reveal', () => {
  assert.deepEqual(S.TEXT_SPEEDS, { slow: 30, normal: 45, fast: 60, instant: Infinity });
  const plain = 'a'.repeat(100);
  assert.equal(S.revealCount(plain, 0, 45), 0);
  assert.ok(Math.abs(S.revealCount(plain, 1, 45) - 45) <= 1, '45 chars after 1 s at 45 cps');
  assert.equal(S.revealCount(plain, 999, 45), 100);
  assert.equal(S.revealCount(plain, 0.01, Infinity), 100, 'instant shows the whole line');
  const punct = 'Wait, knight. Listen.';
  assert.ok(S.revealTime(punct, 45) > S.revealTime('a'.repeat(punct.length), 45) + 0.15, 'pauses after commas and full stops');
  assert.equal(S.revealCount(punct, S.revealTime(punct, 45), 45), punct.length);
  let prev = 0;
  for (let t = 0; t <= 1; t += 0.02) { const n = S.revealCount(punct, t, 45); assert.ok(n >= prev); prev = n; }
});

test('Story::test_barks_cooldown_no_repeat_and_quiet', () => {
  const speakers = Object.keys(S.BARKS);
  assert.ok(speakers.length >= 3);
  for (const s of speakers) {
    assert.ok(s in S.SPEAKERS, 'bark speaker exists');
    assert.ok(S.BARKS[s].length >= 3);
    for (const l of S.BARKS[s]) assert.ok(l.length <= 60, 'barks are short: ' + l);
  }
  const s = speakers[0];
  const b = new S.BarkScheduler(6);
  const a = b.pick(s, 10);
  assert.ok(S.BARKS[s].includes(a));
  assert.equal(b.pick(s, 12), null, 'cooldown');
  const c = b.pick(s, 16.5);
  assert.ok(c && c !== a, 'no repeat twice in a row');
  b.quiet(s);
  assert.equal(b.pick(s, 100), null, 'quiet after talking');
  assert.ok(b.pick(speakers[1], 100), 'others still talk');
});

test('Story::test_dialogue_panel_ui', () => {
  const t = src('src/game/dialogue.ts');
  assert.match(t, /export class DialoguePanel/);
  for (const m of ['play(', 'press(', 'isOpen(', 'setSpeed(', 'dispose(']) assert.ok(t.includes(m), 'DialoguePanel.' + m);
  assert.match(t, /export function showAreaCard/);
  assert.match(t, /export function showBark/);
  assert.ok(t.includes('aria-live'), 'screen-reader friendly');
  assert.ok(t.includes('prefers-reduced-motion'), 'respects reduced motion');
  assert.ok(!/from '\.\/game/.test(t), 'UI module does not import the game loop');
});
