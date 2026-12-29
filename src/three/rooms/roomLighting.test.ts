import assert from 'node:assert/strict';
import test from 'node:test';
import { roomLightRig, ROOM_LIGHT_RIGS } from './roomLighting';
import { ROOMS, CORRIDOR_HALF, roomSide } from './roomsData';

test('every room has a fixed two-spot and one-point light rig inside its own room', () => {
  for (const room of ROOMS) {
    const rig = roomLightRig(room.id);
    assert.ok(rig, `${room.id} rig`);
    assert.equal(rig.spots.length, 2);
    const side = roomSide(room.id);
    assert.ok(Math.abs(rig.point.x) > CORRIDOR_HALF);
    assert.equal(Math.sign(rig.point.x), side);
    for (const [index, spot] of rig.spots.entries()) {
      for (const value of [spot.x, spot.y, spot.z, spot.tx, spot.ty, spot.tz, spot.angle, spot.penumbra, spot.distance, spot.decay]) {
        assert.ok(Number.isFinite(value), `${room.id} spot ${index} finite`);
      }
      assert.ok(spot.intensity > 0);
      assert.ok(Math.abs(spot.x) > CORRIDOR_HALF, `${room.id} spot ${index} inside room`);
    }
  }
});

test('all rooms share the same light count so shaders never recompile on entry', () => {
  assert.equal(Object.keys(ROOM_LIGHT_RIGS).length, ROOMS.length);
  for (const room of ROOMS) {
    const rig = ROOM_LIGHT_RIGS[room.id];
    assert.equal(rig.spots.length, 2);
  }
});

test('the child room keeps its window sun as the key spot and a stronger ceiling point', () => {
  const child = ROOM_LIGHT_RIGS['child-adolescent'];
  assert.ok(child.spots[0].x < CORRIDOR_HALF * -1);
  assert.ok(child.spots[0].distance > 15);
  assert.ok(child.point.intensity > ROOM_LIGHT_RIGS['individual-therapy'].point.intensity);
});

test('daylight is softened on the balanced profile and missing rooms give null', () => {
  const rig = roomLightRig('individual-therapy');
  assert.ok(rig);
  assert.equal(rig.spots[1].intensity, 18);
  assert.equal(rig.spots[1].balancedIntensity, 14);
  assert.equal(roomLightRig(null), null);
  assert.equal(roomLightRig('not-a-room'), null);
});
