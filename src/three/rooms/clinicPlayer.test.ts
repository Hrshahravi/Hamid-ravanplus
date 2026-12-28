import test from 'node:test';
import assert from 'node:assert/strict';
import { ClinicPlayer } from './clinicPlayer';
import {
  DOOR_PASS_PROGRESS,
  FLOOR_Y,
  WALK_SPEED_MAX,
  WALK_SPEED_MIN,
  createClinicWorld,
  nearestDoor,
  resolvePlayerPosition,
  roomAtPosition,
  roomsToMount,
  surfaceAtPosition,
  viewPoseForRoom,
  zoneAtPosition,
} from './clinicWorld';
import { ambienceFor, distanceAttenuation, doorLevel, footstepLevel } from './clinicAudio';

const world = createClinicWorld();
const step = (player: ClinicPlayer, frames: number, dt = 1 / 30) => {
  for (let index = 0; index < frames; index += 1) player.update(dt);
};

test('the world contains the corridor, eight doors and room colliders', () => {
  assert.equal(world.doors.length, 8);
  assert.ok(world.staticColliders.length > 100);
  assert.ok(world.doors.some((door) => door.roomId === 'child-adolescent' && door.side === -1));
  assert.ok(world.doors.some((door) => door.roomId === 'addiction' && door.side === 1));
});

test('position maps to the lobby, corridor and each of the eight rooms', () => {
  assert.equal(roomAtPosition(0, 18.6), null);
  assert.equal(zoneAtPosition(0, 18.6), 'lobby');
  assert.equal(zoneAtPosition(0, 2), 'corridor');

  const samples: Array<[string, number, number]> = [
    ['child-adolescent', -7.2, 8.75],
    ['clinical-psychology', -7.2, 0.25],
    ['individual-therapy', -7.2, -8.25],
    ['couples-family', -7.2, -16.75],
    ['sex-therapy', 7.2, 8.75],
    ['anxiety-stress', 7.2, 0.25],
    ['trauma-grief', 7.2, -8.25],
    ['addiction', 7.2, -16.75],
  ];
  for (const [id, x, z] of samples) {
    assert.equal(roomAtPosition(x, z), id);
    assert.equal(zoneAtPosition(x, z), 'room');
  }
});

test('the player starts in reception on the floor with gravity settled', () => {
  const player = new ClinicPlayer(world);
  assert.equal(player.zone, 'lobby');
  assert.equal(player.roomId, null);
  assert.equal(player.y, FLOOR_Y);
  player.y = 2.4;
  player.vy = 0;
  step(player, 40);
  assert.equal(player.y, FLOOR_Y);
  assert.equal(player.grounded, true);
  assert.equal(player.snapshot().grounded, true);
});

test('movement is capped by the adjustable speed range', () => {
  const player = new ClinicPlayer(world);
  player.setSpeed(99);
  assert.equal(player.speed, WALK_SPEED_MAX);
  player.setSpeed(-5);
  assert.equal(player.speed, WALK_SPEED_MIN);
});

test('walls stop the walker and push the capsule out cleanly', () => {
  const player = new ClinicPlayer(world);
  player.setPose({ x: 2.9, z: 5, yaw: 0, pitch: 0 });
  assert.ok(player.x <= 2.63, `expected pushed out of corridor wall, got ${player.x}`);
  player.setKey('KeyD', true);
  step(player, 60);
  assert.ok(player.x <= 2.63, `expected wall to hold the walker, got ${player.x}`);
  assert.equal(zoneAtPosition(player.x, player.z), 'corridor');
});

test('furniture blocks the walker', () => {
  // Individual therapy desk: centre x=9.3, z=0.05, half extents 0.475 x 1.15.
  const resolved = resolvePlayerPosition(world, new ClinicPlayer(world).doors, 9.3, 0.05);
  assert.ok(Math.abs(resolved.x - 9.3) > 0.1 || Math.abs(resolved.z - 0.05) > 0.1);
});

test('a closed door blocks entry and the opened door lets the walker in', () => {
  const player = new ClinicPlayer(world);
  player.setPose({ x: -2.45, z: 10.95, yaw: Math.PI / 2, pitch: 0 });
  assert.equal(player.roomId, null);
  player.setKey('KeyW', true);
  step(player, 45);
  assert.ok(player.x > -2.7, `closed door should stop entry, got x=${player.x}`);
  assert.equal(player.roomId, null);

  const interacted = player.interact();
  assert.equal(interacted?.roomId, 'child-adolescent');
  assert.equal(interacted?.opening, true);
  const events = player.takeEvents();
  assert.ok(events.some((event) => event.type === 'door' && event.roomId === 'child-adolescent' && event.opening));

  step(player, 45);
  assert.ok(player.doors['child-adolescent'].progress >= DOOR_PASS_PROGRESS);
  step(player, 80);
  assert.ok(player.x < -3.2, `open door should let the walker inside, got x=${player.x}`);
  assert.equal(player.roomId, 'child-adolescent');
  assert.ok(player.y === FLOOR_Y);
});

test('a door closes behind a walker who has moved away from it', () => {
  const player = new ClinicPlayer(world);
  player.setPose({ x: -2.45, z: 10.95, yaw: Math.PI / 2, pitch: 0 });
  player.toggleDoor('child-adolescent', true);
  step(player, 50);
  assert.ok(player.doors['child-adolescent'].progress > DOOR_PASS_PROGRESS);
  // Move well inside the room, away from the door.
  player.setPose({ x: -7.2, z: 8.2, yaw: 0, pitch: 0 });
  const before = player.doors['child-adolescent'].target;
  step(player, 120);
  assert.ok(before === 1);
  assert.equal(player.doors['child-adolescent'].target, 0);
  assert.ok(player.doors['child-adolescent'].progress < 0.2);
});

test('interaction only reaches a door that is close enough', () => {
  const player = new ClinicPlayer(world);
  player.setPose({ x: 0, z: 18.6, yaw: 0, pitch: 0 });
  assert.equal(player.interact(), null);
  assert.equal(nearestDoor(world, player.doors, 0, 18.6), null);

  player.setPose({ x: -2.4, z: 10.95, yaw: Math.PI / 2, pitch: 0 });
  assert.ok(nearestDoor(world, player.doors, player.x, player.z));
});

test('every one of the eight doors opens from the corridor side', () => {
  for (const door of world.doors) {
    const player = new ClinicPlayer(world);
    const corridorX = door.side * 2.4;
    player.setPose({ x: corridorX, z: door.doorZ, yaw: door.side === 1 ? -Math.PI / 2 : Math.PI / 2, pitch: 0 });
    const result = player.interact();
    assert.equal(result?.roomId, door.roomId);
    assert.equal(result?.opening, true);
    step(player, 40);
    assert.ok(player.doors[door.roomId].progress > DOOR_PASS_PROGRESS, `${door.roomId} door did not open`);
  }
});

test('nearby room streaming keeps interiors affordable', () => {
  const corridor = roomsToMount(0, 8.2, 'balanced');
  assert.equal(corridor.length, 2);
  assert.ok(corridor.includes('child-adolescent'));
  assert.ok(corridor.includes('sex-therapy'));

  const inside = roomsToMount(-7.2, 8.75, 'high');
  assert.deepEqual(inside, ['child-adolescent']);

  const lowNearBoundary = roomsToMount(0, 5.2, 'low');
  assert.equal(lowNearBoundary.length, 2);
  const highNearBoundary = roomsToMount(0, 5.2, 'high');
  assert.ok(highNearBoundary.length >= lowNearBoundary.length);

  assert.deepEqual(roomsToMount(0, 18.6, 'high'), []);
  assert.equal(roomsToMount(0, 16.5, 'balanced').length, 2);
});

test('every room has a collision-free viewpoint inside it for its name', () => {
  for (const door of world.doors) {
    const pose = viewPoseForRoom(door.roomId);
    assert.equal(roomAtPosition(pose.x, pose.z), door.roomId);
    const player = new ClinicPlayer(world);
    player.setPose(pose);
    assert.equal(player.roomId, door.roomId);
    assert.ok(Math.hypot(player.x - pose.x, player.z - pose.z) < 0.05);
  }
});

test('surfaces give footsteps their own material', () => {
  assert.equal(surfaceAtPosition(0, 5, null), 'wood');
  assert.equal(surfaceAtPosition(-7.2, 0.25, 'clinical-psychology'), 'stone');
  assert.equal(surfaceAtPosition(-7.2, -8.25, 'individual-therapy'), 'wood');
  assert.equal(surfaceAtPosition(-7.3, 17, null), 'rug');
});

test('audio levels fall off with distance and rooms have distinct tones', () => {
  assert.equal(distanceAttenuation(0), 1);
  assert.ok(distanceAttenuation(4) < distanceAttenuation(1.5));
  assert.ok(doorLevel(6) < doorLevel(1));
  assert.ok(footstepLevel(2.4) > footstepLevel(0.4));
  const child = ambienceFor('child-adolescent', 'room');
  const calm = ambienceFor('sex-therapy', 'room');
  const corridor = ambienceFor(null, 'corridor');
  assert.notEqual(child.filter, calm.filter);
  assert.notEqual(child.tone, corridor.tone);
});
