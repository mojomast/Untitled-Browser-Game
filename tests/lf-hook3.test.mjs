// Approved test (coordinator, wave 3 wiring). Run:
//   node --experimental-strip-types --test tests/lf-hook3.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const X = await import('../src/game/extrasave.ts');
const SH = await import('../src/game/shop.ts');
const SQ = await import('../src/game/sidequests.ts');
const AR = await import('../src/game/setpieces.ts');
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Extra::test_save_roundtrip_and_tolerance', () => {
  assert.equal(X.EXTRA_KEY, 'little-fox-neon-extra-v1');
  const e = X.emptyExtra();
  assert.deepEqual(e, { v: 1, wallet: { shards: 0, bought: {} }, side: SQ.emptySide(), arenas: [], items: [] });
  for (const bad of [null, '', '{', '[]', '{"v":9}', '{"v":1,"wallet":5,"side":"x","arenas":[1,2],"items":{}}'])
    assert.deepEqual(X.parseExtra(bad).v, 1, 'tolerates ' + bad);
  const odd = X.parseExtra('{"v":1,"wallet":{"shards":-4,"bought":{"heal":"x"}},"arenas":["' + AR.SET_PIECES[0].id + '","nope"],"items":["a","a",7]}');
  assert.equal(odd.wallet.shards, 0); assert.deepEqual(odd.wallet.bought, {});
  assert.deepEqual(odd.arenas, [AR.SET_PIECES[0].id], 'unknown arena ids dropped');
  assert.deepEqual(odd.items, ['a']);
  const s = { ...e, wallet: { shards: 12, bought: { [SH.STOCK[0].id]: 1 } }, arenas: [AR.SET_PIECES[0].id], items: ['x'] };
  assert.deepEqual(X.parseExtra(X.serializeExtra(s)), s);
});

test('Extra::test_every_effect_and_reward_is_handled', () => {
  for (const i of SH.STOCK) {
    const p = X.effectPlan(i.effect);
    assert.ok(p && Object.keys(p).length >= 1, 'effect has a plan: ' + i.effect);
    for (const v of Object.values(p)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  }
  assert.deepEqual(X.effectPlan('no-such-effect'), {});
  const items = [...SQ.SIDE_QUESTS.map((q) => q.reward.item), ...AR.SET_PIECES.map((a) => a.reward.item)].filter(Boolean);
  for (const it of items) assert.ok(X.KNOWN_ITEMS.includes(it), 'reward item is grantable: ' + it);
});

test('Wire3::test_game_wires_shop_side_quests_and_arenas', () => {
  const t = src('src/game/game.ts');
  for (const m of ['shop', 'shopui', 'sidequests', 'setpieces', 'extrasave'])
    assert.match(t, new RegExp("from '\\./" + m + "(\\.ts)?'"), 'game imports ' + m);
  for (const c of ['new ShopPanel', 'MERCHANT', 'buy(', 'effectPlan(', 'SIDE_QUESTS', 'accept(', 'onEvent(', 'turnIn(', 'sideStatus(',
                   'new ArenaRun', '.start()', '.update(', '.reset()', 'parseExtra(', 'serializeExtra(', 'EXTRA_KEY'])
    assert.ok(t.includes(c), 'game uses ' + c);
});
