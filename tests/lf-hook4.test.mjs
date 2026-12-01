// Approved test (coordinator, wave 4 wiring). Run:
//   node --experimental-strip-types --test tests/lf-hook4.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Wire4::test_game_wires_settings_map_and_qol', () => {
  const t = src('src/game/game.ts');
  for (const m of ['settings', 'settingsui', 'mapfog', 'travel', 'minimap', 'qol', 'qolui'])
    assert.match(t, new RegExp("from '\\./" + m + "(\\.ts)?'"), 'game imports ' + m);
  for (const c of ['new SettingsMenu', 'parseSettings(', 'serializeSettings(', 'PALETTES', 'TEXT_SCALE', 'new FogGrid', 'new MarkerSet', 'new Minimap',
                   'TRAVEL_NODES', 'canTravel(', 'new DamageNumbers', 'new DamageLayer', 'new AutoSave', 'new SaveIndicator', 'glyphFor(', 'detectScheme('])
    assert.ok(t.includes(c), 'game uses ' + c);
  assert.ok(/settings\.damageNumbers|damageNumbers\s*[:=]/.test(t) && t.includes('.enabled'), 'damage numbers follow the setting');
  assert.ok(/questTracker/.test(t), 'quest tracker toggle honoured');
});

test('Wire4::test_input_audio_and_cutscenes', () => {
  const inp = src('src/input.ts');
  assert.ok(/setBinds|applyBinds|applySettings/.test(inp), 'input reads rebinds from settings');
  assert.ok(inp.includes('this.stickAimY = right.y'), 'right-stick fix intact');
  const a = src('src/game/audio.ts');
  for (const f of ['uiMove(', 'uiConfirm(', 'uiBack(']) assert.ok(a.includes(f), 'procedural UI sound ' + f);
  const e = src('src/game/endscreens.ts');
  assert.ok(e.includes('HoldSkip') && e.includes('HoldRing'), 'cutscenes use hold-to-skip');
  const html = src('index.html');
  assert.ok(html.includes('id="settings-btn"'), 'a settings button opens the full settings menu');
});
