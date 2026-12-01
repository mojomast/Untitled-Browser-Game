// Approved test (coordinator, modularity slice S8b). Run:
//   node --experimental-strip-types --test tests/pk-mod-player.test.mjs
// Player rules depend on an engine-neutral ActorView, not the three.js SpriteRig, so they run headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const slot = (v = 0) => ({ value: v });
const color = () => { const c = { r: 0, g: 0, b: 0, set(r, g, b) { c.r = r; c.g = g; c.b = b; return c; } }; return { value: c }; };
const fakeRig = () => ({ mesh: { visible: false }, walking: slot(), flash: slot(), scaleX: slot(1), scaleY: slot(1), emissive: color() });

test('PlayerView::test_port_declares_the_actor_view', () => {
  const v = src('src/ports/view.ts');
  assert.match(v, /export (type|interface) ActorView\b/);
  for (const f of ['mesh', 'walking', 'flash', 'scaleX', 'scaleY', 'emissive']) assert.match(v, new RegExp('\\b' + f + '\\b'), 'ActorView has ' + f);
  assert.doesNotMatch(v, /from\s+['"]/, 'the port imports nothing');
});

test('PlayerView::test_player_module_is_engine_neutral', () => {
  const p = src('src/player.ts');
  assert.doesNotMatch(p, /from\s+'\.\/billboard/, 'no SpriteRig import');
  for (const m of p.matchAll(/from\s+'([^']+)'/g)) {
    assert.match(m[1], /^\.\/(collision|relics|tune|meta|rng)(\.ts)?$|^\.\/(core|ports|content)\//, 'player.ts imports only core-layer modules: ' + m[1]);
  }
});

test('PlayerView::test_player_simulates_headless', async () => {
  const P = await import('../src/player.ts');
  const R = await import('../src/relics.ts');
  const M = await import('../src/meta.ts');
  const stats = R.computeBuildStats([], M.defaultMeta());
  const rig = fakeRig();
  const p = P.createPlayer(rig, stats);
  P.resetPlayerForRun(p, stats, 0, 0);
  assert.equal(rig.mesh.visible, true);
  const x0 = p.x;
  const buffers = { attack: 0, heavy: 0, dodge: 0, spin: 0, javelin: 0 };
  for (let i = 0; i < 10; i++) P.updatePlayer(p, 1 / 60, 1, 0, null, buffers, [], true, stats);
  assert.ok(p.x > x0, 'moves right under input');
  assert.equal(rig.walking.value, 1, 'view shows walking');
});
