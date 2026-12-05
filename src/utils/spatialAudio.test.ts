import test from 'node:test';
import assert from 'node:assert/strict';
import { spatialPositionFor } from './spatialAudio';

test('spatialPositionFor places "front" ahead of the listener on -Z', () => {
  const front = spatialPositionFor('front', 0);
  assert.ok(front.z < 0);
  assert.equal(front.x, 0);
  assert.equal(front.y, 0);
});

test('left and right sit on opposite sides of +X', () => {
  const left = spatialPositionFor('left', 0);
  const right = spatialPositionFor('right', 0);
  assert.ok(left.x < 0);
  assert.ok(right.x > 0);
  assert.ok(Math.abs(left.x + right.x) < 0.001);
});

test('back sits behind the listener on +Z', () => {
  const back = spatialPositionFor('back', 0);
  assert.ok(back.z > 0);
  assert.equal(back.x, 0);
});

test('above and below move on the vertical axis', () => {
  assert.ok(spatialPositionFor('above', 0).y > 0);
  assert.ok(spatialPositionFor('below', 0).y < 0);
});

test('azimuth wraps beyond one full turn', () => {
  const wrapped = spatialPositionFor('front', 450);
  const expected = spatialPositionFor('front', 90);
  assert.equal(wrapped.x, expected.x);
  assert.equal(wrapped.z, expected.z);
});

test('a larger distance moves the source further away', () => {
  const near = spatialPositionFor('front', 0, 2);
  const far = spatialPositionFor('front', 0, 6);
  assert.equal(near.z, -2);
  assert.equal(far.z, -6);
});
