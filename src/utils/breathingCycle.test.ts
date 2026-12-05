import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BREATH_CYCLE_SECONDS,
  breathCycles,
  breathPhase,
  breathPhaseProgress,
  breathScale,
} from './breathingCycle';

test('the 4-2-6 pattern is one 12 second cycle', () => {
  assert.equal(BREATH_CYCLE_SECONDS, 12);
  assert.equal(breathPhase(0), 'Inhale');
  assert.equal(breathPhase(3.9), 'Inhale');
  assert.equal(breathPhase(4), 'Hold');
  assert.equal(breathPhase(5.9), 'Hold');
  assert.equal(breathPhase(6), 'Exhale');
  assert.equal(breathPhase(11.9), 'Exhale');
  assert.equal(breathPhase(12), 'Inhale');
});

test('phase progress runs from 0 to 1 inside each phase', () => {
  assert.equal(breathPhaseProgress(0), 0);
  assert.ok(Math.abs(breathPhaseProgress(2) - 0.5) < 0.001);
  assert.equal(breathPhaseProgress(4), 0);
  assert.ok(Math.abs(breathPhaseProgress(5) - 0.5) < 0.001);
  assert.equal(breathPhaseProgress(6), 0);
  assert.ok(Math.abs(breathPhaseProgress(9) - 0.5) < 0.001);
});

test('the orb scale grows, holds and shrinks without a jump', () => {
  assert.equal(breathScale(0), 1);
  assert.ok(breathScale(2) > 1 && breathScale(2) < 1.18);
  assert.equal(breathScale(4), 1.18);
  assert.equal(breathScale(5), 1.18);
  assert.ok(breathScale(9) < 1.18 && breathScale(9) > 1);
  assert.ok(Math.abs(breathScale(12) - 1) < 0.001);
});

test('the scale stays continuous across the cycle boundary', () => {
  const before = breathScale(11.999);
  const after = breathScale(12.001);
  assert.ok(Math.abs(before - 1) < 0.01);
  assert.ok(Math.abs(after - 1) < 0.01);
});

test('cycles count only completed 12 second runs', () => {
  assert.equal(breathCycles(0), 0);
  assert.equal(breathCycles(11.9), 0);
  assert.equal(breathCycles(12), 1);
  assert.equal(breathCycles(47), 3);
});

test('negative and invalid input is treated as the start of a cycle', () => {
  assert.equal(breathPhase(-3), 'Inhale');
  assert.equal(breathScale(Number.NaN), 1);
  assert.equal(breathCycles(Number.POSITIVE_INFINITY), 0);
});
