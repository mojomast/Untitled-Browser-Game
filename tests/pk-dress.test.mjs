// Approved test (coordinator). Rooms scale with area size and are dressed with the prop kit. Run:
//   node --experimental-strip-types --test tests/pk-dress.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { roomExtent } = await import('../src/roomsize.ts');

test('Dress::test_room_extent_by_size', () => {
  const n = roomExtent('normal', 'courtyard'), l = roomExtent('large', 'courtyard'), g = roomExtent('grand', 'courtyard');
  assert.ok(n.halfW >= 11 && n.halfD >= 9.5, 'normal rooms keep at least today\'s size');
  assert.ok(l.halfW * l.halfD >= n.halfW * n.halfD * 1.6, 'large rooms are at least 1.6x the floor area');
  assert.ok(g.halfW * g.halfD >= n.halfW * n.halfD * 2.5, 'grand rooms are at least 2.5x the floor area');
  assert.ok(g.halfW <= 30 && g.halfD <= 26, 'still fits the camera and fog');
  assert.ok(roomExtent('normal', 'boss').halfW >= 12, 'boss arenas stay roomy');
});

test('Dress::test_rooms_use_kit_and_landmark', () => {
  const rooms = readFileSync(new URL('../src/rooms.ts', import.meta.url), 'utf8');
  assert.ok(/buildPropLayer\(/.test(rooms) && /scatter\(/.test(rooms) && /kitFor\(/.test(rooms), 'rooms are dressed with the prop kit');
  assert.ok(/roomExtent\(/.test(rooms), 'room extent follows the area size');
  assert.ok(/landmark/.test(rooms), 'rooms build the area landmark');
  assert.ok(/\.dispose\(\)/.test(rooms), 'prop layers are disposed with the room');
});
