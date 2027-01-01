import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chosenVoice,
  isPersianVoice,
  missingVoiceNote,
  parseVoiceChoice,
  pauseAfterChunk,
  pickVoice,
  rankVoicesFor,
  speechLocale,
  splitForSpeech,
  speechTextForTts,
  ttsFailureNote,
  voiceProblem,
  voicesFor,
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
  // Underscore tags and ISO Persian codes are the same language.
  for (const tag of ['fa_IR', 'fa', 'FAS-IR', 'pes-IR']) {
    const voice = { name: 'Device', lang: tag };
    assert.equal(isPersianVoice(voice), true, tag);
    assert.equal(pickVoice([voice], 'fa-IR')?.name, 'Device', tag);
    assert.equal(voicesFor([voice], 'fa-IR').length, 1, tag);
  }
});

test('a missing Persian voice or server TTS failure stays a speech notice, not an AI failure', () => {
  assert.match(missingVoiceNote('fa'), /صدای فارسی ندارد/);
  assert.match(missingVoiceNote('en'), /no Persian voice/);
  assert.match(missingVoiceNote('fa'), /صدای سرور/);
  assert.match(ttsFailureNote('fa', 'generation'), /پاسخ نوشته می‌شود/);
  assert.match(ttsFailureNote('fa', 'playback'), /پخش صدا/);
  assert.match(ttsFailureNote('en', 'generation'), /answer stays written/);
  assert.doesNotMatch(ttsFailureNote('fa'), /مدل|هوش مصنوعی/);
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

test('only voices of the reading language are offered to choose from', () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Daria', lang: 'bg-BG' },
    { name: 'Persian A', lang: 'fa-IR' },
    { name: 'Dari', lang: 'fa-AF' },
    { name: 'Persian (Iran)', lang: '' },
  ];
  assert.deepEqual(
    voicesFor(voices, 'fa-IR').map((voice) => voice.name),
    ['Persian A', 'Dari', 'Persian (Iran)'],
  );
  assert.deepEqual(
    voicesFor(voices, 'en-US').map((voice) => voice.name),
    ['Samantha'],
  );
  assert.deepEqual(voicesFor(iphoneVoices(), 'fa-IR'), []);
});

function iphoneVoices() {
  return [
    { name: 'Daria', lang: 'bg-BG' },
    { name: 'Samantha', lang: 'en-US' },
  ];
}

test('a chosen voice is kept when it is still on the device, else the best match is used', () => {
  const voices = [
    { name: 'Persian A', lang: 'fa-IR' },
    { name: 'Persian B', lang: 'fa-IR' },
    { name: 'Dari', lang: 'fa-AF' },
  ];
  assert.equal(chosenVoice(voices, 'fa-IR', 'Dari')?.name, 'Dari');
  assert.equal(chosenVoice(voices, 'fa-IR', 'Persian B')?.name, 'Persian B');
  // A name from another device, or a wrong-language voice, is not used.
  assert.equal(chosenVoice(voices, 'fa-IR', 'Removed Voice')?.name, 'Persian A');
  assert.equal(chosenVoice(voices, 'fa-IR', 'Samantha')?.name, 'Persian A');
  assert.equal(chosenVoice(voices, 'fa-IR', null)?.name, 'Persian A');
  // No Persian voice on the device still gives null, whatever was stored.
  assert.equal(chosenVoice(iphoneVoices(), 'fa-IR', 'Persian B'), null);
});

test('a stored voice name is trimmed and bounded', () => {
  assert.equal(parseVoiceChoice(null), null);
  assert.equal(parseVoiceChoice('   '), null);
  assert.equal(parseVoiceChoice('  Persian A  '), 'Persian A');
  assert.equal(parseVoiceChoice('x'.repeat(121)), null);
  assert.equal(parseVoiceChoice('x'.repeat(120)), 'x'.repeat(120));
});

test('a long answer is read in calm pieces without losing or rewriting its words', () => {
  assert.deepEqual(splitForSpeech('   '), []);
  assert.deepEqual(splitForSpeech('یک پاسخ کوتاه.'), ['یک پاسخ کوتاه.']);
  const answer = [
    'می‌شنوم که این روزها سخت است.',
    'بیا اول یک نفس آرام بکشیم و بعد با هم یک قدم کوچک انتخاب کنیم.',
    'اگر دوست داشتی، از حال امروزت بیشتر بگو تا همان را با هم ببینیم.',
  ].join(' ');
  const pieces = splitForSpeech(answer, 90);
  assert.ok(pieces.length >= 2);
  for (const piece of pieces) {
    assert.ok(piece.length <= 90, piece);
    assert.ok(piece.trim().length > 0);
  }
  assert.equal(pieces.join(' ').replace(/\s+/g, ' '), answer);
  // Even one very long unpunctuated sentence is split at spaces, never cut mid-word.
  const long = Array.from({ length: 60 }, (_, index) => `واژه${index}`).join(' ');
  const longPieces = splitForSpeech(long, 80);
  assert.ok(longPieces.length > 2);
  assert.equal(longPieces.join(' '), long);
  for (const piece of longPieces) assert.ok(piece.length <= 80);
});

test('the answer is cleaned for speech without rewriting its Persian words', () => {
  const answer =
    '**آرام باش** 😊\n- [راهنمای تنفس](https://example.com/help)\n- عدد 1403 و ۲۵ دقیقه\n- كلمه‌ی عربي ي دارد...';
  const spoken = speechTextForTts(answer, 'fa');
  assert.equal(
    spoken,
    'آرام باش راهنمای تنفس عدد ۱۴۰۳ و ۲۵ دقیقه کلمه‌ی عربی ی دارد…',
  );
  assert.equal(spoken.includes('*'), false);
  assert.equal(spoken.includes('http'), false);
  assert.equal(spoken.includes('😊'), false);
  // The Persian half-space stays: it is part of the spelling.
  assert.ok(spoken.includes('\u200c'));
  // English speech keeps its digits, and strips the same non-words.
  const english = speechTextForTts('**Ready** in 5 minutes. https://example.com', 'en');
  assert.equal(english, 'Ready in 5 minutes.');
});

test('pauses between spoken pieces follow punctuation and stay bounded', () => {
  assert.equal(pauseAfterChunk(''), 80);
  assert.ok(pauseAfterChunk('یک جملهٔ کامل.') > pauseAfterChunk('یک جملهٔ دنباله‌دار،'));
  assert.ok(pauseAfterChunk('یک جملهٔ دنباله‌دار،') > 80);
  assert.ok(pauseAfterChunk('یک جملهٔ کامل؟') <= 250);
  assert.ok(pauseAfterChunk('بدون علامت') >= 80 && pauseAfterChunk('بدون علامت') <= 250);
});

test('the best Persian voice is chosen deterministically, preferring on-device voices', () => {
  const voices = [
    { name: 'Remote', lang: 'fa-IR', localService: false },
    { name: 'Local B', lang: 'fa-IR', localService: true },
    { name: 'Local A', lang: 'fa-IR', localService: true, default: true },
    { name: 'Regional', lang: 'fa-AF', localService: true },
  ];
  assert.deepEqual(
    rankVoicesFor(voices, 'fa-IR').map((voice) => voice.name),
    ['Local A', 'Local B', 'Remote', 'Regional'],
  );
  assert.equal(chosenVoice(voices, 'fa-IR', null)?.name, 'Local A');
  // A stored choice still wins when it is on this device.
  assert.equal(chosenVoice(voices, 'fa-IR', 'Regional')?.name, 'Regional');
  // Without the hint fields, the browser's own order is preserved.
  const plain = [
    { name: 'First', lang: 'fa-IR' },
    { name: 'Second', lang: 'fa-IR' },
  ];
  assert.deepEqual(rankVoicesFor(plain, 'fa-IR').map((voice) => voice.name), ['First', 'Second']);
  assert.equal(rankVoicesFor(voices, 'en-US').length, 0);
});

test('microphone permission and device errors are reported clearly in both languages', () => {
  for (const code of ['NotAllowedError', 'SecurityError', 'NotFoundError', 'NotReadableError']) {
    assert.ok(voiceProblem(code, 'fa').length > 20, code);
    assert.ok(voiceProblem(code, 'en').length > 20, code);
  }
  assert.match(voiceProblem('NotAllowedError', 'en'), /not allowed|permission/i);
  assert.match(voiceProblem('NotFoundError', 'en'), /microphone/i);
  assert.match(voiceProblem('NotReadableError', 'en'), /busy|unavailable/i);
});
