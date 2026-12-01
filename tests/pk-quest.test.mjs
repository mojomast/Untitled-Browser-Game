// Quest line for Pixel Knight Neon: reachable in order, and the waypoint picks the right door. Run:
//   node --experimental-strip-types --test tests/pk-quest.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const Q = await import('../src/quest.ts');
const R = await import('../src/region.ts');
const byId = new Map(R.AREAS.map((a) => [a.id, a]));
const none = new Set();

test('Quest::test_chain_audits_clean', () => {
  assert.deepEqual(Q.auditQuests(), []);
  assert.ok(Q.QUESTS.length >= 5);
  assert.equal(new Set(Q.QUESTS.map((q) => q.id)).size, Q.QUESTS.length);
  for (const q of Q.QUESTS) {
    assert.ok(byId.has(q.target), `${q.id} target`);
    assert.ok(q.title.length > 3 && q.hint.length > 10 && q.voice.length > 10 && q.speaker.length > 3, `${q.id} copy`);
  }
});

test('Quest::test_unlocks_in_gate_order', () => {
  const verbsOrder = Q.QUESTS.filter((q) => q.done.kind === 'verb').map((q) => q.done.verb);
  assert.deepEqual(verbsOrder, ['phase', 'climb', 'grapple']);
  const have = new Set();
  for (const q of Q.QUESTS) {
    assert.ok(Q.reachable(have).has(q.target), `${q.id}: ${q.target} reachable with earlier verbs`);
    if (q.done.kind === 'verb') {
      // Progressive: each later verb room stays out of reach until the previous verb is earned.
      if (have.size > 0) {
        const before = new Set([...have].slice(0, -1));
        assert.ok(!Q.reachable(before).has(q.target), `${q.id} needs the previous verb`);
      }
      assert.equal(byId.get(q.target).grant, q.done.verb);
      have.add(q.done.verb);
    }
  }
  const last = Q.QUESTS[Q.QUESTS.length - 1];
  assert.equal(last.done.kind, 'boss');
  assert.ok(byId.get(last.target).boss);
  for (const q of Q.QUESTS.filter((x) => x.done.kind === 'clear')) assert.ok(byId.get(q.target).miniboss, `${q.id} is a miniboss beat`);
});

test('Quest::test_index_follows_state', () => {
  const st = (verbs, cleared = [], won = false) => ({ verbs: new Set(verbs), cleared: new Set(cleared), visited: new Set(['courtyard']), won });
  assert.equal(Q.questIndex(st([])), 0);
  assert.equal(Q.questIndex(st(['phase'])), 1);
  assert.equal(Q.questIndex(st(['phase', 'climb'])), 2);
  assert.equal(Q.questIndex(st(['phase', 'climb', 'grapple'])), 3);
  assert.equal(Q.questIndex(st(['phase', 'climb', 'grapple'], ['belfry'])), 4);
  assert.equal(Q.questIndex(st(['phase', 'climb', 'grapple'], ['belfry', 'bell-spire'])), 5);
  assert.equal(Q.questIndex(st(['phase', 'climb', 'grapple'], ['belfry', 'bell-spire'], true)), Q.QUESTS.length);
});

test('Quest::test_next_exit_shortest_path', () => {
  const v = (...xs) => new Set(xs);
  assert.deepEqual(Q.nextExit('courtyard', 'cloister', none, none), { dir: 'e', to: 'cloister', hops: 1 });
  assert.equal(Q.nextExit('cloister', 'cloister', none, none), null, 'already there');
  // The crypt sits behind the phase curtain.
  assert.equal(Q.nextExit('courtyard', 'crypt', none, none), null);
  assert.deepEqual(Q.nextExit('cloister', 'crypt', v('phase'), none), { dir: 'w', to: 'courtyard', hops: 2 });
  // Rookery: crypt → courtyard → forge → (climb) rookery.
  assert.deepEqual(Q.nextExit('crypt', 'rookery', v('phase', 'climb'), none), { dir: 'e', to: 'courtyard', hops: 3 });
  assert.deepEqual(Q.nextExit('forge', 'rookery', v('phase'), none), null, 'climb wall closed without climb');
  assert.deepEqual(Q.nextExit('forge', 'rookery', v('phase', 'climb'), none), { dir: 'n', to: 'rookery', hops: 1 });
  assert.deepEqual(Q.nextExit('rookery', 'belfry', v('phase', 'climb', 'grapple'), none), { dir: 'e', to: 'belfry', hops: 1 });
  assert.deepEqual(Q.nextExit('belfry', 'bell-spire', v('phase', 'climb', 'grapple'), none), { dir: 'e', to: 'bell-spire', hops: 1 });
  // From the spire back to the Sanctum: the long way round without the belfry drop...
  const all = v('phase', 'climb', 'grapple');
  assert.deepEqual(Q.nextExit('bell-spire', 'sanctum', all, none), { dir: 'w', to: 'belfry', hops: 6 });
  // ...and the belfry drop shortcut cuts it once it is open.
  const drop = Q.nextExit('belfry', 'sanctum', all, new Set(['belfry-drop']));
  assert.deepEqual(drop, { dir: 's', to: 'cloister', hops: 4 });
});

test('Quest::test_map_marks_target', () => {
  const cells = R.mapCells(new Set(['courtyard']), 'courtyard', 'rookery', 'forge');
  const rook = cells.find((c) => c.col === 2 && c.row === 0);
  assert.ok(rook && rook.quest, 'target shown even before it is seen');
  assert.equal(rook.name, 'Lantern Rookery', 'the quest names its room, so the map does too');
  assert.ok(cells.find((c) => c.col === 2 && c.row === 1).route, 'next hop marked');
  assert.equal(R.mapCells(new Set(['courtyard']), 'courtyard').filter((c) => c.quest).length, 0, 'old call unchanged');
});

test('Quest::test_game_wires_tracker', () => {
  const g = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
  for (const call of ['tickQuest()', 'hud.quest(', 'hud.questToast(', 'hud.questMarker(', 'nextExit(', 'meta.questBest']) assert.ok(g.includes(call), `game.ts lacks ${call}`);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['quest', 'quest-toast', 'quest-marker', 'map-quest']) assert.ok(html.includes(`id="${id}"`), `index.html lacks #${id}`);
  const meta = readFileSync(new URL('../src/meta.ts', import.meta.url), 'utf8');
  assert.ok(meta.includes('questBest') && meta.includes('questHeard'));
});
