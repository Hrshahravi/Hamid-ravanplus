import assert from 'node:assert/strict';
import test from 'node:test';
import { visemeAt, visemeAtElapsed, visemeAtTime, visemeForBoundary, visemeForChar } from './avatarVisemes.ts';

test('Persian letters move to a mouth shape, never to a random one', () => {
  assert.equal(visemeForChar('آ'), 'aa');
  assert.equal(visemeForChar('ا'), 'aa');
  assert.equal(visemeForChar('ی'), 'I');
  assert.equal(visemeForChar('و'), 'O');
  assert.equal(visemeForChar('ف'), 'U');
  assert.equal(visemeForChar('ب'), 'rest');
  assert.equal(visemeForChar('م'), 'rest');
  assert.equal(visemeForChar('ر'), 'E');
  assert.equal(visemeForChar(' '), 'rest');
  assert.equal(visemeForChar(''), 'rest');
});

test('a character boundary picks the viseme at that index only', () => {
  const answer = 'سلام، حالت چطور است؟';
  assert.equal(visemeAt(answer, 0), 'I');
  assert.equal(visemeAt(answer, 2), 'aa');
  assert.equal(visemeAt(answer, -1), 'rest');
  assert.equal(visemeAt(answer, 999), 'rest');
});

test('the fallback clock reads the answer’s letters at a calm pace', () => {
  const answer = 'سلام حالت چطور است';
  assert.equal(visemeAtElapsed(answer, 0), 'I');
  assert.equal(visemeAtElapsed(answer, 0.2), visemeAt(answer, 2));
  assert.equal(visemeAtElapsed(answer, 999), visemeAt(answer, answer.length - 1));
  assert.equal(visemeAtElapsed('', 1), 'rest');
  assert.equal(visemeAtElapsed(answer, -1), 'rest');
});

test('the weighted clock holds vowels longer, closes at pauses and stays bounded', () => {
  const answer = 'سلام، حالت چطور است؟';
  assert.equal(visemeAtTime(answer, -1), 'rest');
  assert.equal(visemeAtTime('', 0.5), 'rest');
  assert.equal(visemeAtTime(answer, 0), visemeForChar('س'));
  // A space and punctuation close the mouth.
  let sawRestAtPause = false;
  let cursor = 0;
  for (let index = 0; index < answer.length; index += 1) {
    const shape = visemeForChar(answer[index]);
    cursor += shape === 'rest' ? 0.07 : shape === 'aa' || shape === 'O' || shape === 'U' ? 0.125 : 0.085;
    if (/[،؟ ]/.test(answer[index]) && visemeAtTime(answer, cursor - 0.01) === 'rest') {
      sawRestAtPause = true;
    }
  }
  assert.equal(sawRestAtPause, true);
  // Long after the end the last shape holds; it never becomes a random one.
  assert.equal(visemeAtTime(answer, 999), visemeForChar(answer[answer.length - 1]));
});

test('boundary shapes close on stops and nudge vowels without inventing shapes', () => {
  assert.equal(visemeForBoundary('ب', 0), 'rest');
  assert.equal(visemeForBoundary('پ', 0), 'rest');
  assert.equal(visemeForBoundary('م', 0), 'rest');
  assert.equal(visemeForBoundary('سلام', 0), 'I');
  assert.equal(visemeForBoundary('سلام', -1), 'rest');
  assert.equal(visemeForBoundary('سلام', 99), 'rest');
  // A long a followed by i is nudged toward the transition, never random.
  assert.equal(visemeForBoundary('ایی', 0), 'E');
  const allowed = new Set(['aa', 'E', 'I', 'O', 'U', 'rest']);
  for (let index = 0; index < 'حالت چطور است'.length; index += 1) {
    assert.ok(allowed.has(visemeForBoundary('حالت چطور است', index)));
  }
});
