// Approved test (coordinator, wave 2). Run:
//   node --experimental-strip-types --test tests/lf-shop.test.mjs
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
const BESTIARY = (await import('../src/game/bestiary.ts')).BESTIARY;
const HP = Object.fromEntries(BESTIARY.map((b) => [b.kind, b.hp]));
const SPEAKERS = (await import('../src/game/story.ts')).SPEAKERS;
const PACE = await import('../src/game/pacing.ts');
const SH = await import('../src/game/shop.ts');

test('Shop::test_stock', () => {
  assert.ok(SH.STOCK.length >= 8);
  const ids = new Set(SH.STOCK.map((i) => i.id)); assert.equal(ids.size, SH.STOCK.length);
  const kinds = new Set(SH.STOCK.map((i) => i.kind));
  for (const k of ['consumable', 'boon', 'trinket']) assert.ok(kinds.has(k), 'stock has a ' + k);
  for (const i of SH.STOCK) {
    assert.ok(i.name.length <= 24 && i.desc.length >= 10 && i.desc.length <= 80, i.id);
    assert.ok(Number.isInteger(i.price) && i.price > 0 && Number.isInteger(i.max) && i.max >= 1);
    assert.equal(typeof i.icon, 'string');
  }
  assert.ok(SPEAKERS[SH.MERCHANT.speaker], 'merchant is a story speaker');
  assert.ok(PACE.REST_AREAS.includes(SH.MERCHANT.area), 'merchant stands in a rest area');
});

test('Shop::test_buy_is_pure_and_guarded', () => {
  const s0 = SH.emptyWallet(50);
  assert.deepEqual(s0, { shards: 50, bought: {} });
  const cheap = SH.STOCK.slice().sort((a, b) => a.price - b.price)[0];
  const r = SH.buy(s0, cheap.id, 0);
  assert.equal(r.ok, true); assert.equal(r.state.shards, 50 - cheap.price); assert.equal(r.state.bought[cheap.id], 1);
  assert.deepEqual(s0, { shards: 50, bought: {} }, 'input not mutated');
  assert.equal(SH.buy(SH.emptyWallet(0), cheap.id, 0).ok, false);
  assert.equal(SH.buy(SH.emptyWallet(0), cheap.id, 0).reason, 'funds');
  assert.equal(SH.buy(s0, 'nope', 0).reason, 'unknown');
  const one = SH.STOCK.find((i) => i.max === 1);
  assert.ok(one, 'some item is unique');
  const w = SH.buy(SH.emptyWallet(9999), one.id, 0).state;
  assert.equal(SH.buy(w, one.id, 0).reason, 'soldout');
});

test('Shop::test_prices_and_generosity', () => {
  for (const i of SH.STOCK) {
    assert.equal(SH.priceFor(i, 0, 0), i.price);
    if (i.max > 1) assert.ok(SH.priceFor(i, 0, 1) > i.price, 'repeat buys cost more: ' + i.id);
    assert.ok(SH.priceFor(i, 1, 0) >= i.price, 'NG+ never cheaper');
  }
  const inc = SH.expectedIncome;
  assert.ok(inc(0) === 0 && inc(3) > inc(1) && inc(10) > inc(3));
  const cheapest = Math.min(...SH.STOCK.map((i) => i.price));
  assert.ok(cheapest <= inc(2), 'something affordable early (generous start)');
  const sink = SH.STOCK.reduce((s, i) => { let t = 0; for (let k = 0; k < i.max; k++) t += SH.priceFor(i, 0, k); return s + t; }, 0);
  assert.ok(sink > inc(14), 'buying everything takes more than one full playthrough of income');
});

test('Shop::test_shop_panel_ui', () => {
  const t = src('src/game/shopui.ts');
  assert.match(t, /export class ShopPanel/);
  for (const m of ['open(', 'close(', 'isOpen(', 'nav(', 'press(', 'dispose(']) assert.ok(t.includes(m), 'ShopPanel.' + m);
  assert.ok(!/from '\.\/game/.test(t));
});
