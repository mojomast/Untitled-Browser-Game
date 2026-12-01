// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-qol.test.mjs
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
const Q = await import('../src/game/qol.ts');
const ACTIONS = (await import('../src/game/settings.ts')).ACTIONS;

test('Qol::test_damage_numbers', () => {
  const d = new Q.DamageNumbers(24);
  d.spawn(5, 0, 1, 0, 'hit', 'e1');
  assert.equal(d.items().length, 1);
  d.spawn(3, 0, 1, 0, 'hit', 'e1');
  assert.equal(d.items().length, 1, 'quick hits on one target merge');
  assert.equal(d.items()[0].value, 8);
  d.update(0.2); d.spawn(2, 0, 1, 0, 'hit', 'e1');
  assert.equal(d.items().length, 2, 'after the merge window a new number appears');
  const y0 = d.items()[0].y; d.update(0.1); assert.ok(d.items()[0].y > y0, 'numbers rise');
  for (let i = 0; i < 60; i++) d.spawn(1, i, 0, 0, 'crit', 't' + i);
  assert.ok(d.items().length <= 24, 'pool cap');
  d.update(5); assert.equal(d.items().length, 0, 'they expire');
  d.enabled = false; d.spawn(9, 0, 0, 0, 'hit', 'x'); assert.equal(d.items().length, 0, 'can be turned off');
});

test('Qol::test_glyphs', () => {
  for (const a of ACTIONS) for (const s of ['keyboard', 'xbox', 'playstation']) assert.ok(typeof Q.glyphFor(a, s) === 'string' && Q.glyphFor(a, s).length >= 1, a + '/' + s);
  assert.notEqual(Q.glyphFor('attack', 'xbox'), Q.glyphFor('attack', 'playstation'));
  assert.equal(Q.detectScheme(''), 'keyboard');
  assert.equal(Q.detectScheme('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)'), 'xbox');
  assert.equal(Q.detectScheme('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  assert.equal(Q.detectScheme('Generic USB Joystick'), 'xbox');
});

test('Qol::test_autosave_and_hold_skip', () => {
  const s = new Q.AutoSave(20);
  assert.equal(s.tick(0), false, 'nothing dirty');
  s.mark('kill'); assert.equal(s.tick(5), true, 'first save'); assert.equal(s.tick(6), false);
  s.mark('kill'); assert.equal(s.tick(10), false, 'throttled'); assert.equal(s.tick(26), true);
  s.mark('quest'); assert.equal(s.tick(27), true, 'important events save at once');
  const h = new Q.HoldSkip(1);
  assert.equal(h.update(0.5, true), false); assert.ok(Math.abs(h.progress - 0.5) < 1e-9);
  assert.equal(h.update(0.2, false), false); assert.equal(h.progress, 0, 'release resets');
  assert.equal(h.update(0.6, true), false); assert.equal(h.update(0.6, true), true, 'fires once when full');
  assert.equal(h.update(0.6, true), false, 'only once');
});

test('Qol::test_qol_ui', () => {
  const t = src('src/game/qolui.ts');
  for (const c of ['SaveIndicator', 'DamageLayer', 'HoldRing']) assert.match(t, new RegExp('export class ' + c));
  assert.ok(t.includes('prefers-reduced-motion'));
  assert.ok(!/from '\.\/game/.test(t));
});
