import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADAPTIVE_SCALE_MAX,
  ADAPTIVE_SCALE_MIN,
  QUALITY_SETTINGS,
  adaptivePixelRatio,
  initialQualityState,
  nextAdaptiveScale,
  nextQualityState,
  renderPixelRatio,
} from './quality';

const run = (profile: 'high' | 'balanced' | 'low', samples: number[]) => {
  let state = initialQualityState(profile);
  for (const fps of samples) state = nextQualityState(state, fps);
  return state;
};

test('two slow windows drop the profile by one step', () => {
  assert.equal(run('high', [40, 40]).profile, 'balanced');
  assert.equal(run('balanced', [30, 30]).profile, 'low');
});

test('a single slow window is not enough', () => {
  assert.equal(run('high', [40]).profile, 'high');
  assert.equal(run('high', [40, 55]).profile, 'high');
});

test('climbing a level needs five comfortable windows', () => {
  assert.equal(run('low', [60, 60, 60, 60]).profile, 'low');
  assert.equal(run('low', [60, 60, 60, 60, 60]).profile, 'balanced');
});

test('the lowest profile never drops further and the top never overclimbs', () => {
  assert.equal(run('low', [20, 20, 20, 20]).profile, 'low');
  assert.equal(run('high', [60, 60, 60, 60, 60, 60, 60]).profile, 'high');
});

test('mid-range frame rates keep the current profile steady', () => {
  assert.equal(run('balanced', [52, 54, 50, 53, 51, 52]).profile, 'balanced');
});

test('the accessible profile is never changed by a sample', () => {
  assert.equal(run('high', [20, 20, 20, 20, 20]).profile, 'low');
  let state = initialQualityState('accessible');
  state = nextQualityState(state, 12);
  assert.equal(state.profile, 'accessible');
});

test('an invalid frame rate leaves the state untouched', () => {
  const state = initialQualityState('high');
  assert.deepEqual(nextQualityState(state, Number.NaN), state);
});



test('a weaker profile renders fewer device pixels', () => {
  const high = renderPixelRatio('high', 3);
  const balanced = renderPixelRatio('balanced', 3);
  const low = renderPixelRatio('low', 3);
  assert.ok(high > balanced);
  assert.ok(balanced > low);

  // On a 1x device the profile still lowers the render scale below 1.
  assert.equal(renderPixelRatio('high', 1), 1);
  assert.ok(renderPixelRatio('balanced', 1) < 1);
  assert.ok(renderPixelRatio('low', 1) < renderPixelRatio('balanced', 1));

  // Clamped into the profile's own range, and safe for an unknown ratio.
  assert.ok(renderPixelRatio('high', 8) <= 1.75);
  assert.equal(renderPixelRatio('balanced', Number.NaN), 0.85);
});

test('mobile balanced keeps soft shadows with a smaller shadow map, and low stays light', () => {
  assert.equal(QUALITY_SETTINGS.high.shadows, true);
  assert.equal(QUALITY_SETTINGS.balanced.shadows, true);
  assert.equal(QUALITY_SETTINGS.low.shadows, false);
  assert.equal(QUALITY_SETTINGS.balanced.shadowMapSize, 1024);
  assert.ok(QUALITY_SETTINGS.high.shadowMapSize > QUALITY_SETTINGS.balanced.shadowMapSize);
  assert.ok(QUALITY_SETTINGS.balanced.shadowMapSize >= QUALITY_SETTINGS.low.shadowMapSize);
  assert.equal(QUALITY_SETTINGS.accessible.shadows, false);
});

test('adaptive resolution keeps full ratio when within budget and settles when over budget', () => {
  // 60 fps comfortably inside a 20 ms budget leaves the scale at full.
  let scale = 1;
  for (let index = 0; index < 8; index += 1) scale = nextAdaptiveScale(scale, 16, 20);
  assert.equal(scale, ADAPTIVE_SCALE_MAX);
  // A device missing the budget drops its scale, bounded by the floor.
  let slow = 1;
  for (let index = 0; index < 120; index += 1) slow = nextAdaptiveScale(slow, 45, 20);
  assert.ok(slow < 1 && slow >= ADAPTIVE_SCALE_MIN);
  // Once recovered, it climbs back up instead of staying locked low.
  let recovered = slow;
  for (let index = 0; index < 120; index += 1) recovered = nextAdaptiveScale(recovered, 12, 20);
  assert.ok(recovered > slow && recovered <= ADAPTIVE_SCALE_MAX);
  // Invalid measurements are ignored.
  assert.equal(nextAdaptiveScale(0.8, Number.NaN, 16.7), 0.8);
  assert.equal(nextAdaptiveScale(0.8, 20, 0), 0.8);
});

test('adaptive pixel ratio scales inside the device bounds without changing the profile contract', () => {
  const base = renderPixelRatio('balanced', 2);
  assert.ok(adaptivePixelRatio('balanced', 2, 1) === base);
  assert.ok(adaptivePixelRatio('balanced', 2, 0.7) < base);
  assert.ok(adaptivePixelRatio('balanced', 2, 0.01) >= 0.6);
  assert.ok(adaptivePixelRatio('high', 2, 1) <= QUALITY_SETTINGS.high.dpr[1]);
});
