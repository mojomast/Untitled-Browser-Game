// Approved test (coordinator, modularity slice S7a). Run:
//   node --experimental-strip-types --test tests/pk-mod-audioport.test.mjs
// The game talks to sound through an engine-neutral AudioCues port; a null sink runs headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const P = await import('../src/ports/audio.ts');
const USED = [...new Set([...src('src/game.ts').matchAll(/\baudio\.([a-zA-Z]+)\(/g)].map((m) => m[1]))].sort();

test('AudioPort::test_port_lists_every_cue_the_game_calls', () => {
  assert.ok(USED.length >= 30, 'game.ts calls audio cues');
  const port = src('src/ports/audio.ts');
  assert.match(port, /export (interface|type) AudioCues\b/);
  for (const m of USED) assert.match(port, new RegExp('\\b' + m + '\\s*\\('), 'AudioCues declares ' + m);
  assert.doesNotMatch(port, /from\s+['"](three|\.\.\/audio|\.\/audio)/, 'port does not depend on an implementation');
});

test('AudioPort::test_null_sink_accepts_every_cue_silently', () => {
  const sink = P.createNullAudio();
  for (const m of USED) {
    assert.equal(typeof sink[m], 'function', 'null sink has ' + m);
    assert.doesNotThrow(() => sink[m]('x', 1, true));
  }
});

test('AudioPort::test_web_audio_bus_implements_the_port', () => {
  const a = src('src/audio.ts');
  assert.match(a, /class AudioBus\s+implements\s+AudioCues\b/);
  assert.match(a, /import\s+type\s*\{[^}]*\bAudioCues\b[^}]*\}\s*from\s*'\.\/ports\/audio(\.ts)?'/);
});
