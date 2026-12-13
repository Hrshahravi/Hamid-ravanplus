import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STAGES, stageFor, stageInstruction } from './conversation';

/*
 * The conversation's shape: it moves, it never moves backwards, and every stage
 * has a line in both languages. The safety screens run before this, so a crisis
 * never reaches a stage at all.
 */

test('the stage moves forward with the conversation and never backwards', () => {
  assert.equal(stageFor(0), 'understand');
  assert.equal(stageFor(1), 'understand');
  assert.equal(stageFor(2), 'clarify');
  assert.equal(stageFor(3), 'clarify');
  assert.equal(stageFor(4), 'formulate');
  assert.equal(stageFor(6), 'intervene');
  assert.equal(stageFor(8), 'exercise');
  assert.equal(stageFor(10), 'review');
  assert.equal(stageFor(40), 'review');
});

test('a missing or impossible turn count starts at the beginning', () => {
  assert.equal(stageFor(-3), 'understand');
  assert.equal(stageFor(Number.NaN), 'understand');
  assert.equal(stageFor(Number.POSITIVE_INFINITY), 'understand');
});

test('every stage has a distinct line in both languages', () => {
  for (const stage of STAGES) {
    const fa = stageInstruction(stage, 'fa');
    const en = stageInstruction(stage, 'en');
    assert.ok(fa.length > 40, stage);
    assert.ok(en.length > 40, stage);
    assert.notEqual(fa, en, stage);
    assert.ok(fa.includes('مرحله'), stage);
    assert.ok(en.includes('Stage:'), stage);
  }
  const english = new Set(STAGES.map((stage) => stageInstruction(stage, 'en')));
  assert.equal(english.size, STAGES.length);
});

test('the first stage asks for one question, not an interview', () => {
  assert.match(stageInstruction('understand', 'en'), /at most one question/);
  assert.match(stageInstruction('understand', 'fa'), /یک پرسش/);
  // The review stage asks about the exercise, not about a new topic.
  assert.match(stageInstruction('review', 'en'), /last exercise/);
});
