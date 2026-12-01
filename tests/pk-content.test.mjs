// Gale wing content: reachability, enemy data, and the two world upgrades.
//   node --experimental-strip-types --test tests/pk-content.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const region = await import('../src/region.ts');
const quests = await import('../src/quest.ts');
const bestiary = await import('../src/bestiary.ts');
const gear = await import('../src/gear.ts');
const relics = await import('../src/relics.ts');
const pacing = await import('../src/pacing.ts');
const dress = await import('../src/areadress.ts');
const codex = await import('../src/codex.ts');
const story = await import('../src/story.ts');

const NEW_AREAS = ['gale-aerie', 'gale-loft', 'saltglass-cache'];
const NEW_FOES = ['caster', 'charger', 'swooper', 'burrower', 'splitter', 'harrier'];
const byId = new Map(region.AREAS.map((area) => [area.id, area]));

test('Content::test_gale_wing_is_reachable_after_phase', () => {
  assert.deepEqual(region.auditReachability(), []);
  for (const id of NEW_AREAS) assert.ok(byId.has(id), id);
  const phase = quests.reachable(new Set(['phase']));
  assert.ok(phase.has('gale-aerie'), 'the aerie opens once Phase Step is known');
  assert.ok(phase.has('gale-loft'), 'the loft is on the open side of the aerie');
  assert.ok(!phase.has('saltglass-cache'), 'the cache stays shut without the Hook');
  const early = quests.reachable(new Set());
  assert.ok(!early.has('gale-aerie') && !early.has('gale-loft') && !early.has('saltglass-cache'));
  const hooked = quests.reachable(new Set(['phase', 'grapple']));
  assert.ok(hooked.has('saltglass-cache'), 'the Hook opens the secret room');
});

test('Content::test_secret_room_sits_behind_an_ability_gate', () => {
  const aerie = byId.get('gale-aerie');
  const cache = byId.get('saltglass-cache');
  const gate = aerie.links.find((link) => link.to === 'saltglass-cache');
  assert.equal(gate.gate, 'grapple');
  assert.equal(gate.dir, 'w');
  assert.ok(cache.links.some((link) => link.to === 'gale-aerie' && link.dir === 'e'));
  assert.equal(cache.secret, 'stamina');
  assert.equal(aerie.miniboss, true);
  assert.equal(byId.get('gale-loft').shrine, true);
  assert.ok(pacing.REST_AREAS.includes('gale-loft'));
  assert.ok(pacing.INTENSITY['gale-aerie'] < 1);
  assert.ok(pacing.INTENSITY['gale-loft'] <= 0.3);
});

test('Content::test_new_areas_have_their_own_dress_and_cards', () => {
  for (const id of NEW_AREAS) {
    assert.ok(dress.AREA_DRESS[id], id + ' palette');
    assert.ok(dress.AREA_KITS[id].length >= 4, id + ' props');
    const card = story.AREA_CARDS[id];
    assert.equal(card.title, byId.get(id).title);
    assert.ok(card.subtitle.length >= 8 && card.subtitle.length <= 60);
  }
  const kits = NEW_AREAS.map((id) => dress.AREA_KITS[id].map((prop) => prop.kind).join(','));
  assert.equal(new Set(kits).size, NEW_AREAS.length, 'each area kit is distinct');
  const spawned = Object.values(dress.AREA_SQUADS).flat();
  for (const kind of NEW_FOES) assert.ok(spawned.includes(kind), 'squads spawn ' + kind);
});

test('Content::test_new_foes_have_distinct_data', () => {
  const specs = NEW_FOES.map((kind) => bestiary.foeSpec(kind));
  assert.equal(new Set(specs.map((spec) => spec.counter)).size, NEW_FOES.length);
  assert.equal(new Set(specs.map((spec) => spec.name)).size, NEW_FOES.length);
  assert.ok(new Set(specs.map((spec) => spec.role)).size >= 4, 'several roles');
  assert.equal(bestiary.foeSpec('caster').role, 'ranged');
  assert.equal(bestiary.foeSpec('charger').role, 'tank');
  assert.equal(bestiary.foeSpec('swooper').role, 'striker');
  assert.equal(bestiary.foeSpec('burrower').role, 'striker');
  assert.equal(bestiary.foeSpec('splitter').role, 'fodder');
  assert.equal(bestiary.foeSpec('harrier').role, 'elite');
  assert.ok(bestiary.foeSpec('harrier').hp >= 12 && bestiary.foeSpec('harrier').hp < bestiary.foeSpec('seneschal').hp);
  for (const spec of specs) {
    assert.ok(spec.teleSeconds >= 0.3 && spec.teleSeconds <= 1.6, spec.kind);
    assert.ok(codex.JOURNAL[spec.kind].notes.length === 3);
  }
});

test('Content::test_enemy_module_wires_behaviours', () => {
  const enemy = readFileSync(new URL('../src/enemy.ts', import.meta.url), 'utf8');
  const union = enemy.slice(enemy.indexOf('export type EnemyKind'), enemy.indexOf(';', enemy.indexOf('export type EnemyKind')));
  for (const kind of NEW_FOES) assert.ok(union.includes(`'${kind}'`), 'EnemyKind lacks ' + kind);
  assert.ok(enemy.includes("'burrow'"), 'burrow telegraph');
  assert.ok(enemy.includes("e.kind === 'harrier'"), 'harrier behaviour');
  assert.ok(enemy.includes('enteredPhase2'), 'harrier has a second phase');
  assert.ok(enemy.includes("e.kind === 'charger'") && enemy.includes("'block'"), 'charger can block');
  assert.ok(enemy.includes("e.kind === 'splitter'"), 'splitter behaviour');
  const rooms = readFileSync(new URL('../src/rooms.ts', import.meta.url), 'utf8');
  for (const kind of NEW_FOES) assert.ok(rooms.includes(`'${kind}'`) || rooms.includes('AREA_SQUADS'), 'rooms spawn ' + kind);
  const models = readFileSync(new URL('../src/foemodels.ts', import.meta.url), 'utf8');
  for (const kind of NEW_FOES) assert.ok(models.includes(`'${kind}'`) || models.includes(`${kind}:`), 'model ' + kind);
});

test('Content::test_gear_save_and_build', () => {
  assert.deepEqual(gear.readGear(null), { dashStrike: false, charmSlot: false });
  assert.deepEqual(gear.readGear({ dashStrike: true, charmSlot: 'no' }), { dashStrike: true, charmSlot: false });
  const granted = gear.grantGear(gear.EMPTY_GEAR, 'dash-strike');
  assert.equal(granted.dashStrike, true);
  assert.equal(gear.grantGear(granted, 'dash-strike'), granted, 'granting twice keeps the same flags object when already owned');
  const both = gear.grantGear(granted, 'charm-slot');
  assert.deepEqual(both, { dashStrike: true, charmSlot: true });
  assert.equal(gear.GEAR_PLACEMENTS['gale-loft'].id, 'dash-strike');
  assert.equal(gear.GEAR_PLACEMENTS['saltglass-cache'].id, 'charm-slot');

  const upgrades = {
    vitality: 0, keenEdge: 0, swiftBoots: 0, arcaneQuiver: 0, aegisWard: 0, focusDrill: 0, oathBrand: 0,
  };
  const plain = relics.computeBuildStats([], { upgrades, gear: gear.EMPTY_GEAR });
  const dressed = relics.computeBuildStats([], { upgrades, gear: both });
  assert.equal(plain.dashStrike, false);
  assert.equal(dressed.dashStrike, true);
  assert.equal(dressed.maxHpBonus, plain.maxHpBonus + 1);
  assert.equal(dressed.roomShields, plain.roomShields + 1);
});
