// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-settings.test.mjs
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
const ST = await import('../src/game/settings.ts');
const CORE = ['attack', 'heavy', 'dodge', 'block', 'interact', 'map', 'journal', 'pause'];

test('Settings::test_defaults_and_parse', () => {
  const d = ST.defaultSettings();
  for (const k of ['master', 'music', 'sfx']) assert.ok(d[k] > 0 && d[k] <= 1, k);
  assert.equal(d.v, 1); assert.equal(d.shake, true); assert.equal(d.palette, 'default'); assert.equal(d.textSize, 'normal');
  assert.equal(d.damageNumbers, true); assert.equal(d.questTracker, true); assert.equal(d.glyphs, 'auto'); assert.equal(d.holdToSkip, true);
  for (const a of CORE) assert.ok(ST.ACTIONS.includes(a), 'action ' + a);
  for (const [a, code] of Object.entries({ attack: 'KeyJ', heavy: 'KeyH', dodge: 'Space', block: 'KeyL', interact: 'KeyE', map: 'Tab', journal: 'KeyB' })) assert.ok(d.binds[a].includes(code), a + ' defaults to ' + code);
  assert.ok(d.binds.pause.includes('Escape'));
  assert.deepEqual(ST.parseSettings(null), d);
  assert.deepEqual(ST.parseSettings('{bad'), d);
  const odd = ST.parseSettings(JSON.stringify({ v: 1, master: 7, music: -1, palette: 'neon', textSize: 'huge', binds: { attack: ['KeyZ', 5], nope: ['KeyQ'] } }));
  assert.equal(odd.master, 1); assert.equal(odd.music, 0); assert.equal(odd.palette, 'default'); assert.equal(odd.textSize, 'normal');
  assert.deepEqual(odd.binds.attack, ['KeyZ']); assert.ok(!('nope' in odd.binds));
  for (const a of ST.ACTIONS) assert.ok(Array.isArray(odd.binds[a]) && odd.binds[a].length >= 1, 'missing binds fall back: ' + a);
  const s = { ...d, sfx: 0.3, palette: 'tritanopia' };
  assert.deepEqual(ST.parseSettings(ST.serializeSettings(s)), s);
});

test('Settings::test_rebind_swaps_and_reserves', () => {
  const d = ST.defaultSettings();
  const a = CORE[0], b = CORE[2];
  const target = d.binds[b][0];
  const r = ST.rebind(d, a, target);
  assert.equal(r.ok, true); assert.equal(r.conflict, b);
  assert.equal(r.settings.binds[a][0], target);
  assert.ok(r.settings.binds[b].includes(d.binds[a][0]), 'the other action takes the old key (swap)');
  assert.equal(d.binds[a][0], ST.defaultSettings().binds[a][0], 'pure');
  assert.equal(ST.rebind(d, a, 'Escape').reason, 'reserved');
  assert.equal(ST.rebind(d, 'pause', 'KeyQ').reason, 'reserved');
  assert.equal(ST.rebind(d, 'nope', 'KeyQ').reason, 'unknown');
  const free = ST.rebind(d, a, 'KeyY'); assert.equal(free.ok, true); assert.equal(free.conflict, undefined);
  assert.deepEqual(ST.resetBinds(free.settings).binds, d.binds);
  assert.deepEqual(['KeyJ', 'Space', 'ArrowUp', 'ShiftLeft', 'Digit3', 'Tab'].map(ST.keyLabel), ['J', 'Space', '↑', 'Shift', '3', 'Tab']);
});

test('Settings::test_palettes_and_text', () => {
  assert.deepEqual(Object.keys(ST.PALETTES).sort(), ['default', 'deuteranopia', 'protanopia', 'tritanopia']);
  for (const [name, p] of Object.entries(ST.PALETTES)) {
    for (const k of ['danger', 'ally', 'pickup', 'telegraph', 'quest']) assert.match(p[k], /^#[0-9a-f]{6}$/i, name + '.' + k);
    assert.equal(new Set(Object.values(p).map((c) => c.toLowerCase())).size, Object.values(p).length, name + ' colours are distinct');
  }
  assert.notEqual(ST.PALETTES.deuteranopia.danger, ST.PALETTES.default.danger, 'colour-blind palettes differ from default');
  assert.deepEqual(Object.keys(ST.TEXT_SCALE), ['small', 'normal', 'large', 'xl']);
  assert.equal(ST.TEXT_SCALE.normal, 1); assert.ok(ST.TEXT_SCALE.xl >= 1.4 && ST.TEXT_SCALE.small < 1);
});

test('Settings::test_settings_menu_ui', () => {
  const t = src('src/game/settingsui.ts');
  assert.match(t, /export class SettingsMenu/);
  for (const m of ['open(', 'close(', 'isOpen(', 'nav(', 'press(', 'back(', 'dispose(']) assert.ok(t.includes(m), 'SettingsMenu.' + m);
  for (const tab of ['Audio', 'Controls', 'Display', 'Accessibility']) assert.ok(t.includes(tab));
  assert.ok(t.includes('Press a key'), 'rebinding prompt');
  assert.ok(t.includes('prefers-reduced-motion'));
  assert.ok(!/from '\.\/game/.test(t));
});
