import test from 'node:test';
import assert from 'node:assert/strict';
import { breathCutoffHz, spatialPositionFor } from './spatialAudio';

test('spatialPositionFor places "front" ahead of the listener on -Z', () => {
  const front = spatialPositionFor('front');
  assert.ok(front.z < 0);
  assert.equal(front.x, 0);
  assert.equal(front.y, 0);
});

test('left and right sit on opposite sides of +X', () => {
  const left = spatialPositionFor('left');
  const right = spatialPositionFor('right');
  assert.ok(left.x < 0);
  assert.ok(right.x > 0);
  assert.ok(Math.abs(left.x + right.x) < 0.001);
});

test('back sits behind the listener on +Z', () => {
  const back = spatialPositionFor('back');
  assert.ok(back.z > 0);
  assert.equal(back.x, 0);
});

test('above and below move on the vertical axis', () => {
  assert.ok(spatialPositionFor('above').y > 0);
  assert.ok(spatialPositionFor('below').y < 0);
});

test('an explicit azimuth overrides the direction preset', () => {
  const atNinety = spatialPositionFor('front', 90);
  assert.ok(atNinety.x > 0);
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



test('the breathing cutoff rises with the breath and stays in range', () => {
  assert.equal(breathCutoffHz(1), 900);
  assert.ok(breathCutoffHz(1.09) > 900);
  assert.ok(Math.abs(breathCutoffHz(1.18) - 1116) < 0.001);
  assert.equal(breathCutoffHz(2), 1116);
  assert.equal(breathCutoffHz(Number.NaN), 900);
});
