// Approved test (coordinator). Pure audio math + procedural score for Pixel Knight Neon. Run:
//   node --experimental-strip-types --test tests/pk-mix.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const mix = await import('../src/sound/mix.ts');
const score = await import('../src/sound/score.ts');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('Mix::test_db_gain_roundtrip', () => {
  assert.ok(near(mix.dbToGain(0), 1));
  assert.ok(near(mix.dbToGain(-6), 0.501187, 1e-5));
  assert.ok(near(mix.gainToDb(mix.dbToGain(-17.5)), -17.5, 1e-9));
  assert.ok(mix.gainToDb(0) <= -100, 'silence is very negative, not -Infinity/NaN');
  assert.ok(Number.isFinite(mix.gainToDb(0)));
});

test('Mix::test_vary_stays_in_spread', () => {
  const rs = [0, 0.25, 0.5, 0.999999];
  for (const r of rs) {
    const v = mix.vary(100, 0.08, () => r);
    assert.ok(v >= 92 - 1e-9 && v <= 108 + 1e-9, `vary ${v}`);
  }
  assert.ok(near(mix.vary(100, 0.08, () => 0.5), 100, 1e-9));
});

test('Mix::test_intensity_rises_fast_falls_slow', () => {
  const t = new mix.IntensityTracker(2.5);
  assert.equal(t.level, 0);
  assert.equal(t.update(2, 0.016), 2, 'rising is immediate');
  assert.equal(t.update(0, 1.0), 2, 'holds while the drop is fresh');
  assert.equal(t.update(0, 1.0), 2);
  assert.equal(t.update(0, 0.6), 0, 'drops after the hold');
  assert.equal(t.update(3, 0.016), 3);
  t.update(1, 2.0);
  assert.equal(t.update(3, 0.016), 3, 'a rise resets the drop timer');
  assert.equal(t.update(1, 2.0), 3);
  assert.equal(t.update(1, 0.6), 1);
});

test('Mix::test_layer_gains_monotonic', () => {
  const names = ['pad', 'bass', 'perc', 'lead'];
  const g = [0, 1, 2, 3].map((l) => mix.layerGains(l));
  for (const n of names) {
    for (let i = 1; i < 4; i += 1) assert.ok(g[i][n] >= g[i - 1][n], `${n} drops at level ${i}`);
    for (const lv of g) assert.ok(lv[n] >= 0 && lv[n] <= 1);
  }
  assert.ok(g[0].pad > 0, 'exploring keeps a pad');
  assert.equal(g[0].perc, 0);
  assert.equal(g[0].lead, 0);
  assert.equal(g[1].lead, 0);
  assert.ok(g[2].perc > 0 && g[2].lead > 0);
  assert.ok(g[3].perc >= 0.9 && g[3].bass >= 0.9);
});

test('Mix::test_duck_envelope', () => {
  const depth = 9, a = 0.02, h = 0.15, r = 0.6;
  const floor = mix.dbToGain(-depth);
  assert.equal(mix.duckGain(depth, -0.1, a, h, r), 1);
  assert.ok(near(mix.duckGain(depth, a, a, h, r), floor, 1e-6));
  assert.ok(near(mix.duckGain(depth, a + h * 0.5, a, h, r), floor, 1e-6));
  const mid = mix.duckGain(depth, a + h + r * 0.5, a, h, r);
  assert.ok(mid > floor && mid < 1);
  assert.equal(mix.duckGain(depth, a + h + r + 0.01, a, h, r), 1);
  let prev = 0;
  for (let t = a; t <= a + h + r; t += 0.01) { const v = mix.duckGain(depth, t, a, h, r); assert.ok(v >= prev - 1e-9); prev = v; }
});

const AREAS = ['courtyard', 'cloister', 'forge', 'crypt', 'rookery', 'belfry', 'sanctum', 'sanctuary', 'vault', 'well', 'gauntlet'];

test('Score::test_themes_per_area', () => {
  const sigs = new Set();
  for (const id of AREAS) {
    const th = score.themeFor(id);
    assert.ok(th.bpm >= 60 && th.bpm <= 180, `${id} bpm`);
    assert.ok(th.root >= 36 && th.root <= 72, `${id} root`);
    assert.ok(th.scale.length >= 5 && th.scale[0] === 0 && th.scale.every((s) => s >= 0 && s < 12));
    sigs.add(`${th.bpm}|${th.root}|${th.scale.join(',')}`);
  }
  assert.ok(sigs.size >= 8, 'at least 8 distinct themes across the 11 areas');
  assert.ok(score.themeFor('sanctum').bpm >= 120, 'the boss room drives');
  assert.ok(score.themeFor('unknown-area').bpm > 0, 'fallback theme');
  assert.ok(Math.abs(score.stepSeconds(120) - 0.125) < 1e-9);
});

test('Score::test_bar_events_deterministic_and_in_key', () => {
  const th = score.themeFor('forge');
  for (const level of [0, 1, 2, 3]) {
    for (let bar = 0; bar < 8; bar += 1) {
      const a = score.barEvents(th, bar, level, 1234);
      const b = score.barEvents(th, bar, level, 1234);
      assert.deepEqual(a, b, 'deterministic');
      for (const ev of a) {
        assert.ok(Number.isInteger(ev.step) && ev.step >= 0 && ev.step < 16);
        assert.ok(ev.dur > 0 && ev.vel > 0 && ev.vel <= 1);
        if (ev.layer !== 'perc') {
          const pc = (((ev.midi - th.root) % 12) + 12) % 12;
          assert.ok(th.scale.includes(pc), `${ev.layer} note ${ev.midi} out of key`);
        }
        if (level === 0) assert.ok(ev.layer === 'pad' || ev.layer === 'bass', 'explore = pad/bass only');
        if (level === 1) assert.notEqual(ev.layer, 'lead');
      }
      if (level >= 2) assert.ok(a.some((e) => e.layer === 'perc'), 'combat has percussion');
    }
  }
  const s1 = JSON.stringify(score.barEvents(th, 3, 2, 1));
  const s2 = JSON.stringify(score.barEvents(th, 3, 2, 999));
  const s3 = JSON.stringify(score.barEvents(th, 4, 2, 1));
  assert.ok(s1 !== s2 || s1 !== s3, 'seed or bar varies the pattern');
});
