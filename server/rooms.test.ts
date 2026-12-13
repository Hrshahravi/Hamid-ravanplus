import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOMS } from '../src/three/rooms/roomsData.ts';
import { ROOM_IDS, ROOM_PROFILES, roomPrompt, roomProfile } from './rooms';

/*
 * The eight rooms, as the companion sees them.
 *
 * These tests tie the companion's rooms to the clinic the 3D scene is built from:
 * a room cannot exist in the clinic without a behaviour line, and a behaviour
 * line cannot exist for a room that is not in the clinic.
 */

test('every room of the clinic has a profile, and there are eight', () => {
  assert.equal(ROOMS.length, 8);
  assert.equal(ROOM_PROFILES.length, 8);
  assert.deepEqual(
    ROOM_PROFILES.map((room) => room.id),
    ROOMS.map((room) => room.id),
  );
});

test('the profile keeps the room’s own name and purpose, in both languages', () => {
  for (const room of ROOMS) {
    const profile = roomProfile(room.id);
    assert.ok(profile, room.id);
    assert.equal(profile?.nameFa, room.nameFa);
    assert.equal(profile?.nameEn, room.nameEn);
    assert.equal(profile?.purposeFa, room.purposeFa);
    assert.equal(profile?.purposeEn, room.purposeEn);
  }
});

test('every room has its own behaviour line, and none is the generic one', () => {
  const behaviours = ROOM_PROFILES.map((room) => room.behaviour);
  assert.equal(new Set(behaviours).size, 8);
  for (const behaviour of behaviours) {
    assert.ok(behaviour.length > 80, behaviour);
    assert.equal(behaviour.includes('Answer as the general companion'), false);
  }
});

test('a room prompt names the room and the purpose the clinic records for it', () => {
  for (const room of ROOMS) {
    const persian = roomPrompt(room.id, 'fa');
    const english = roomPrompt(room.id, 'en');
    assert.ok(persian?.includes(room.nameFa), room.id);
    assert.ok(english?.includes(room.nameEn), room.id);
    assert.ok(english?.includes(room.purposeEn), room.id);
  }
});

test('an unknown room, or none, adds no prompt', () => {
  assert.equal(roomPrompt(null, 'fa'), null);
  assert.equal(roomPrompt(undefined, 'en'), null);
  assert.equal(roomPrompt('child-room', 'en'), null);
  assert.equal(roomProfile('child-room'), null);
  assert.equal(ROOM_IDS.length, 8);
});
