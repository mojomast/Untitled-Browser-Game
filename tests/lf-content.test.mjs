// Content pass: Bellmeadow, Saltglass Reach, Hush Grove, and the wild foes.
//   node --experimental-strip-types --test tests/lf-content.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const Z = await import('../src/game/zones.ts');
const N = await import('../src/game/nav.ts');
const C = await import('../src/game/content.ts');
const B = await import('../src/game/bestiary.ts');
const Codex = await import('../src/game/codex.ts');

const IDS = ['bellmead', 'saltglass', 'hush'];
const KINDS = ['bumble', 'toad', 'newt', 'hare', 'cricket', 'hart'];
const FOUR = ['pounce', 'burrow', 'sight', 'glide'];
const byId = new Map(Z.ZONES.map((z) => [z.id, z]));

test('Content::test_new_zones_connect_after_existing_unlocks', () => {
  assert.deepEqual(C.CONTENT_ZONE_DEFS.map((z) => z.id), IDS);
  const palettes = new Set(IDS.map((id) => C.PALETTES[id].floor));
  assert.equal(palettes.size, 3, 'each zone has its own floor palette');
  for (const id of IDS) {
    const zone = byId.get(id);
    assert.ok(zone, id);
    assert.equal(zone.name.length >= 3, true);
    assert.ok(zone.secret, `${id} secret`);
    const s = zone.secret;
    assert.ok(s.x > zone.rect.minX && s.x < zone.rect.maxX && s.z > zone.rect.minZ && s.z < zone.rect.maxZ, `${id} secret inside`);
    assert.ok(N.zoneRoute('court', id, FOUR), `${id} reachable with the four verbs`);
    assert.equal(N.zoneRoute('court', id, []), null, `${id} stays shut with no verbs`);
  }
  assert.ok(N.zoneRoute('court', 'bellmead', ['pounce']), 'Bellmeadow opens on pounce');
  assert.equal(N.zoneRoute('court', 'bellmead', ['burrow', 'sight', 'glide']), null, 'Bellmeadow still wants pounce');
  assert.ok(N.zoneRoute('court', 'saltglass', ['sight']), 'Saltglass opens on sight');
  assert.equal(N.zoneRoute('court', 'hush', ['burrow']), null, 'the grove path also crosses the orchard');
  assert.ok(N.zoneRoute('court', 'hush', ['pounce', 'burrow']), 'Hush Grove opens after pounce and burrow');
  assert.equal(C.CONTENT_LINKS.find((l) => l.a === 'orchard' && l.b === 'hush').needs.join(','), 'pounce,burrow');
});

test('Content::test_new_creatures_have_distinct_data', () => {
  const specs = KINDS.map((kind) => B.foeSpec(kind));
  assert.equal(new Set(specs.map((s) => s.counter)).size, KINDS.length, 'counters differ');
  assert.equal(new Set(specs.map((s) => s.role)).size, KINDS.length, 'roles differ');
  assert.equal(B.foeSpec('hart').role, 'boss');
  assert.equal(B.foeSpec('cricket').role, 'support');
  assert.ok(B.foeSpec('hart').teleSeconds >= 0.8, 'the hart tells its sweep');
  const placed = new Set(C.CONTENT_SPAWNS.map((s) => s.kind));
  for (const kind of KINDS) assert.ok(placed.has(kind), `${kind} is placed`);
  const hart = C.CONTENT_SPAWNS.find((s) => s.kind === 'hart');
  const salt = byId.get('saltglass');
  assert.ok(hart.x > salt.rect.minX && hart.x < salt.rect.maxX && hart.z > salt.rect.minZ && hart.z < salt.rect.maxZ, 'hart stands in Saltglass');
  for (const kind of KINDS) {
    assert.ok(Codex.JOURNAL[kind], `${kind} journal`);
    assert.equal(Codex.JOURNAL[kind].notes.length, 3);
  }
  const foes = readFileSync(new URL('../src/game/foes3.ts', import.meta.url), 'utf8');
  for (const name of ['spawnBumble', 'spawnToad', 'spawnNewt', 'spawnHare', 'spawnCricket', 'spawnHart']) {
    assert.ok(foes.includes(`function ${name}`), name);
  }
  const kinds = readFileSync(new URL('../src/game/enemies.ts', import.meta.url), 'utf8');
  for (const kind of KINDS) assert.ok(kinds.includes(`'${kind}'`), `EnemyKind ${kind}`);
});

test('Content::test_upgrades_default_locked', () => {
  assert.deepEqual(C.readUpgradeFlags({}), { scentUnlocked: false, hopUnlocked: false });
  assert.deepEqual(C.readUpgradeFlags({ scentUnlocked: 1, hopUnlocked: 'yes' }), { scentUnlocked: false, hopUnlocked: false });
  assert.deepEqual(C.readUpgradeFlags({ scentUnlocked: true, hopUnlocked: true }), { scentUnlocked: true, hopUnlocked: true });
  assert.equal(C.UPGRADES.find((u) => u.id === 'scent').zone, 'bellmead');
  assert.equal(C.UPGRADES.find((u) => u.id === 'hop').zone, 'hush');
});
