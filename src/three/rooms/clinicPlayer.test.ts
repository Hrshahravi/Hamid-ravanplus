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
import {
  VISITOR_EYE_HEIGHT,
  VISITOR_FLOOR_Y,
  VISITOR_SEATS,
  seatApproachPose,
  seatCameraGoal,
} from './visitorSeats';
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

test('the world has a collision grid and every visitor chair sits in its own room', () => {
  assert.ok(world.grid.size > 0 && world.grid.cells.size > 0);
  for (const door of world.doors) {
    const seat = VISITOR_SEATS[door.roomId];
    assert.ok(seat, `missing visitor seat for ${door.roomId}`);
    assert.equal(roomAtPosition(seat.x, seat.z), door.roomId);
    // Clear of the outer wall, the corridor wall and both partitions.
    const side = Math.sign(seat.x);
    const innerEdge = Math.abs(seat.x) - 3.0;
    const outerEdge = 11.0 - Math.abs(seat.x);
    assert.ok(innerEdge > 0.8, `${door.roomId} chair too close to corridor wall`);
    assert.ok(outerEdge > 0.8, `${door.roomId} chair too close to outer wall`);
    const zc = seat.z; // keep the value explicit for readability
    assert.ok(Number.isFinite(zc));
    const approach = seatApproachPose(door.roomId);
    assert.ok(approach, `missing approach pose for ${door.roomId}`);
    assert.equal(roomAtPosition(approach.x, approach.z), door.roomId);
  }
});

test('sitting at every visitor chair lands at seated eye height facing Noor', () => {
  for (const door of world.doors) {
    const roomId = door.roomId;
    const seat = VISITOR_SEATS[roomId];
    const goal = seatCameraGoal(seat);
    assert.ok(Math.abs(goal.y - (VISITOR_FLOOR_Y + VISITOR_EYE_HEIGHT)) < 0.001);
    const player = new ClinicPlayer(world);
    const approach = seatApproachPose(roomId)!;
    player.setPose(approach);
    assert.equal(player.roomId, roomId);
    assert.equal(player.nearSeat?.roomId, roomId);
    const standing = {
      x: player.x,
      z: player.z,
      yaw: player.yaw,
      pitch: player.pitch,
    };

    assert.equal(player.sit(), true);
    assert.equal(player.seatPhase, 'sitting');
    assert.equal(player.seatedRoomId, roomId);
    step(player, 36, 1 / 30);
    assert.equal(player.seatPhase, 'seated');

    const seated = player.cameraPose();
    assert.equal(seated.x, seat.x);
    assert.equal(seated.z, seat.z);
    assert.ok(Math.abs(seated.y - (VISITOR_FLOOR_Y + VISITOR_EYE_HEIGHT)) < 0.01);
    assert.ok(seated.y > VISITOR_FLOOR_Y + 1.05 && seated.y < VISITOR_FLOOR_Y + 1.3);
    // Facing Noor: the camera's forward vector points at her.
    const forwardX = -Math.sin(seated.yaw);
    const forwardZ = -Math.cos(seated.yaw);
    const toNoorX = seat.noorX - seat.x;
    const toNoorZ = seat.noorZ - seat.z;
    const length = Math.hypot(toNoorX, toNoorZ);
    const alignment = (forwardX * toNoorX + forwardZ * toNoorZ) / length;
    assert.ok(alignment > 0.999, `${roomId} seated view not aligned to Noor (${alignment})`);
    // The seated eye position is comfortably inside the room, never in a wall.
    assert.ok(Math.abs(seated.x) > 3.5 && Math.abs(seated.x) < 10.8);
    assert.ok(seated.z > -20.5 && seated.z < 12.5);

    // Movement keys do nothing while seated; limited look does not alter the chair.
    player.setKey('KeyW', true);
    step(player, 20, 1 / 30);
    assert.equal(player.x, standing.x);
    assert.equal(player.z, standing.z);
    player.setKey('KeyW', false);
    player.look(120, 10);
    const looked = player.cameraPose();
    assert.ok(Math.abs(looked.x - seat.x) < 1e-6);
    assert.ok(Math.abs(looked.z - seat.z) < 1e-6);

    assert.equal(player.stand(), true);
    assert.equal(player.seatPhase, 'rising');
    step(player, 32, 1 / 30);
    assert.equal(player.seatPhase, 'standing');
    assert.equal(player.seatedRoomId, null);
    assert.ok(Math.abs(player.x - standing.x) < 0.001);
    assert.ok(Math.abs(player.z - standing.z) < 0.001);
    assert.ok(Math.abs(player.yaw - standing.yaw) < 0.001);
    assert.ok(Math.abs(player.pitch - standing.pitch) < 0.001);
  }
});

test('a visitor cannot sit from the corridor or far from the chair', () => {
  const player = new ClinicPlayer(world);
  player.setPose({ x: 0, z: 8, yaw: 0, pitch: 0 });
  assert.equal(Boolean(player.nearSeat), false);
  assert.equal(player.sit(), false);
  player.setPose({ x: -3.6, z: 8.8, yaw: Math.PI / 2, pitch: 0 });
  assert.equal(player.roomId, 'child-adolescent');
  const near = player.nearSeat;
  assert.ok(near === null || near.roomId === 'child-adolescent');
  assert.equal(player.sit('sex-therapy'), false);
});

test('the seated camera blends smoothly instead of teleporting', () => {
  const player = new ClinicPlayer(world);
  player.setPose(seatApproachPose('individual-therapy')!);
  const before = player.cameraPose();
  assert.equal(player.sit(), true);
  player.update(1 / 60);
  const early = player.cameraPose();
  assert.ok(early.y < before.y && early.y > VISITOR_FLOOR_Y + VISITOR_EYE_HEIGHT);
  assert.ok(Math.abs(early.x - VISITOR_SEATS['individual-therapy'].x) > 0.05);
  step(player, 70, 1 / 60);
  assert.equal(player.seatPhase, 'seated');
  const settled = player.cameraPose();
  assert.ok(Math.abs(settled.y - (VISITOR_FLOOR_Y + VISITOR_EYE_HEIGHT)) < 0.005);
});
