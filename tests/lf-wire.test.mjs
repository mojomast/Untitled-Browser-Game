// Approved test (coordinator). Audio wiring + combat level for Little Fox. Run:
//   node --experimental-strip-types --test tests/lf-wire.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { combatLevel } = await import('../src/game/sound/cues.ts');

test('Wire::test_combat_level', () => {
  const base = { awakeFoes: 0, bossActive: false, nearestFoe: Infinity, playerHpFrac: 1 };
  assert.equal(combatLevel(base), 0);
  assert.equal(combatLevel({ ...base, awakeFoes: 2, nearestFoe: 14 }), 1);
  assert.equal(combatLevel({ ...base, awakeFoes: 2, nearestFoe: 4 }), 2);
  assert.equal(combatLevel({ ...base, awakeFoes: 1, nearestFoe: 40, bossActive: true }), 3);
  assert.equal(combatLevel({ ...base, awakeFoes: 1, nearestFoe: 14, playerHpFrac: 0.2 }), 2, 'low health raises tension');
});

test('Wire::test_game_drives_audio', () => {
  const g = readFileSync(new URL('../src/game/game.ts', import.meta.url), 'utf8');
  for (const call of ['audio.setZone(', 'zoneAt(', 'audio.setIntensity(', 'audio.tick(', 'audio.stinger(', 'audio.setPaused(', 'audio.setMusicVolume(', 'audio.setSfxVolume(', 'combatLevel(']) {
    assert.ok(g.includes(call), `game.ts never calls ${call}`);
  }
  for (const k of ["'clear'", "'secret'", "'ability'", "'boss'", "'death'"]) assert.ok(g.includes(`stinger(${k}`), `no ${k} stinger`);
});

test('Wire::test_settings_have_music_and_sfx', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(/id="set-music"/.test(html) && /id="set-sfx"/.test(html), 'settings sliders');
  const hud = readFileSync(new URL('../src/game/hud.ts', import.meta.url), 'utf8');
  assert.ok(hud.includes('onSetMusicVolume') && hud.includes('onSetSfxVolume'));
});
