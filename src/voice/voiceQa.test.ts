import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speechTextForTts } from './persianVoice.ts';
import {
  VOICE_QA_SAMPLES,
  initialVoiceQaSnapshot,
  latencyMs,
  offsetMs,
  sampleKindLabel,
  visemeLabel,
} from './voiceQa.ts';

test('the QA samples cover short, long, numbers, dates and mixed English/Persian text', () => {
  const kinds = new Set(VOICE_QA_SAMPLES.map((sample) => sample.kind));
  assert.deepEqual([...kinds].sort(), ['dates', 'long', 'mixed', 'numbers', 'short']);
  for (const sample of VOICE_QA_SAMPLES) {
    assert.ok(sample.id.length > 0);
    assert.ok(sample.label.length > 0);
    assert.ok(sample.text.trim().length > 10, sample.id);
    assert.ok(sampleKindLabel(sample.kind).length > 0);
    const spoken = speechTextForTts(sample.text, 'fa');
    assert.ok(spoken.length > 10, sample.id);
    assert.equal(spoken.includes('*'), false);
  }
  const long = VOICE_QA_SAMPLES.find((sample) => sample.kind === 'long')!;
  assert.ok(long.text.length > 220, 'the long sample should exercise sentence splitting');
  const mixed = VOICE_QA_SAMPLES.find((sample) => sample.kind === 'mixed')!;
  assert.match(mixed.text, /breathing/);
  assert.match(mixed.text, /I am calm/);
  const numbers = VOICE_QA_SAMPLES.find((sample) => sample.kind === 'numbers')!;
  assert.match(speechTextForTts(numbers.text, 'fa'), /۱۴۰۳/);
});

test('QA display helpers show a dash before a value exists and clear units afterwards', () => {
  const empty = initialVoiceQaSnapshot();
  assert.equal(empty.engine, 'idle');
  assert.equal(empty.requestedAt, null);
  assert.equal(offsetMs(null, 100), '—');
  assert.equal(offsetMs(100, 250), '+150 ms');
  assert.equal(latencyMs(null), '—');
  assert.equal(latencyMs(42), '42 ms');
  assert.equal(visemeLabel('rest'), 'بسته (rest)');
  assert.match(visemeLabel('aa'), /aa/);
  assert.match(visemeLabel('O'), /O/);
});
