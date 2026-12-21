import assert from 'node:assert/strict';
import test from 'node:test';
import { visemeAt, visemeAtElapsed, visemeForChar } from './avatarVisemes.ts';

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
