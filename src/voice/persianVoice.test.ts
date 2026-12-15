import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isPersianVoice,
  missingVoiceNote,
  pickVoice,
  speechLocale,
  voiceProblem,
} from './persianVoice';

test('the engines are asked for the visitor language', () => {
  assert.equal(speechLocale('fa'), 'fa-IR');
  assert.equal(speechLocale('en'), 'en-US');
});

test('a voice is picked by tag before name, and never across languages', () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Dari', lang: 'fa-AF' },
    { name: 'Google فارسی', lang: 'fa-IR' },
  ];
  assert.equal(pickVoice(voices, 'fa-IR')?.name, 'Google فارسی');
  // Only a regional Persian voice is left: it is the same language.
  assert.equal(pickVoice([{ name: 'Dari', lang: 'fa-AF' }], 'fa-IR')?.name, 'Dari');
  // A voice named Persian with no tag still counts.
  assert.equal(
    pickVoice([{ name: 'Persian (Iran)', lang: '' }], 'fa-IR')?.name,
    'Persian (Iran)',
  );
});

test('a device with no Persian voice gives null instead of an English voice', () => {
  assert.equal(
    pickVoice(
      [
        { name: 'Samantha', lang: 'en-US' },
        { name: 'Daniel', lang: 'en-GB' },
      ],
      'fa-IR',
    ),
    null,
  );
  assert.equal(isPersianVoice({ name: 'Samantha', lang: 'en-US' }), false);
  assert.equal(isPersianVoice({ name: 'Farsi', lang: 'xx' }), true);
});

test('a refused microphone is named in the visitor language', () => {
  assert.match(voiceProblem('not-allowed', 'fa'), /میکروفون/);
  assert.match(voiceProblem('not-allowed', 'en'), /Microphone/);
  assert.match(voiceProblem('no-speech', 'fa'), /صدایی شنیده نشد/);
  assert.match(voiceProblem('network', 'en'), /network/);
  // An unknown engine error still answers with a sentence, never an empty one.
  assert.ok(voiceProblem('something-new', 'fa').length > 10);
  assert.ok(voiceProblem(undefined, 'en').length > 10);
});

test('a device without a Persian voice is told so plainly', () => {
  assert.match(missingVoiceNote('fa'), /صدای فارسی ندارد/);
  assert.match(missingVoiceNote('en'), /no Persian voice/);
});
