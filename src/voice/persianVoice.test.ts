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
  // «Daria» is a Bulgarian voice; a bare `dari` substring once picked it.
  assert.equal(isPersianVoice({ name: 'Daria', lang: 'bg-BG' }), false);
  assert.equal(isPersianVoice({ name: 'Dari', lang: 'xx' }), true);
});

test('a refused microphone is named in the visitor language', () => {
  assert.match(voiceProblem('not-allowed', 'fa'), /میکروفون/);
  assert.match(voiceProblem('not-allowed', 'en'), /Microphone/);
  assert.match(voiceProblem('no-speech', 'fa'), /صدایی شنیده نشد/);
  assert.match(voiceProblem('network', 'en'), /network/);
  assert.match(voiceProblem('language-not-supported', 'fa'), /تشخیص گفتار فارسی/);
  // An unknown engine error still answers with a sentence, never an empty one.
  assert.ok(voiceProblem('something-new', 'fa').length > 10);
  assert.ok(voiceProblem(undefined, 'en').length > 10);
});

test('a device with no Persian voice is told so plainly, and never reads Persian in another voice', () => {
  assert.match(missingVoiceNote('fa'), /صدای فارسی ندارد/);
  assert.match(missingVoiceNote('en'), /no Persian voice/);
  // The voice list seen on an iPhone (iOS 18.6, Safari 26.0): 70 voices, none
  // Persian; pickVoice must not hand back a Bulgarian or English voice for fa-IR.
  const iphoneVoices = [
    { name: 'Daria', lang: 'bg-BG' },
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Daniel', lang: 'en-GB' },
    { name: 'Amélie', lang: 'fr-CA' },
  ];
  assert.equal(pickVoice(iphoneVoices, 'fa-IR'), null);
  assert.equal(pickVoice(iphoneVoices, 'en-US')?.name, 'Samantha');
});
