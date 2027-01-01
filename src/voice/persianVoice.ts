import type { LocaleCode } from '../types/mindsync';

/**
 * Helpers for the browser's own speech engines.
 *
 * The Persian voice uses nothing but the device: the browser's speech
 * recognition listens, the existing chat API answers, and the browser's speech
 * synthesis reads the answer aloud. No speech service, key or audio upload is
 * involved, and nothing here runs on a server.
 */

/** What a browser's voice list entry carries, as far as this code reads it. */
export interface VoiceLike {
  name: string;
  lang: string;
  /** True when the voice runs on the device without a network request. */
  localService?: boolean;
  /** True when this is the browser's default voice. */
  default?: boolean;
}

/** The language tag the engines are asked for. */
export function speechLocale(lang: LocaleCode): string {
  return lang === 'fa' ? 'fa-IR' : 'en-US';
}

/**
 * True for a voice whose tag or name says Persian/Farsi.
 *
 * Dari is matched as a whole word: the Bulgarian voice on an iPhone is named
 * «Daria», and a bare `dari` substring picked it as a Persian voice and read
 * the Persian answer in Bulgarian.
 */
export function isPersianVoice(voice: VoiceLike): boolean {
  const tag = voice.lang.trim().toLowerCase().replace(/_/g, '-');
  return (
    /^(fa|fas|per|pes)(-|$)/.test(tag) ||
    /persian|farsi|فارسی|\bdari\b/i.test(voice.name)
  );
}

/**
 * The best voice for a language, or null when the device has none.
 *
 * An exact tag wins, then the same language in any region, then a voice named
 * Persian. A device with only an English voice gives null, and the caller says
 * so instead of pretending the Persian was read in Persian.
 */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], locale: string): T | null {
  const target = locale.toLowerCase().replace(/_/g, '-');
  const language = target.split('-')[0];
  const tagOf = (voice: T) => voice.lang.trim().toLowerCase().replace(/_/g, '-');
  const exact = voices.find((voice) => tagOf(voice) === target);
  if (exact) return exact;
  const same = voices.find((voice) => tagOf(voice).startsWith(language));
  if (same) return same;
  if (target === 'fa-ir') return voices.find(isPersianVoice) ?? null;
  return null;
}

/**
 * The voices that speak a language, in the browser's own order.
 *
 * Persian keeps the strict check above so a device with no Persian voice gets
 * an empty list instead of a wrong-language voice.
 */
export function voicesFor<T extends VoiceLike>(voices: readonly T[], locale: string): T[] {
  const language = locale.toLowerCase().replace(/_/g, '-').split('-')[0];
  if (language === 'fa') return voices.filter(isPersianVoice);
  return voices.filter((voice) =>
    voice.lang.trim().toLowerCase().replace(/_/g, '-').startsWith(language),
  );
}

/**
 * The voices for a language, best choice first and deterministic:
 * an exact locale match beats a regional one, an on-device voice beats a
 * network voice, the browser's default breaks a tie, and otherwise the
 * browser's own order is kept. No voice is invented.
 */
export function rankVoicesFor<T extends VoiceLike>(voices: readonly T[], locale: string): T[] {
  const target = locale.toLowerCase().replace(/_/g, '-');
  const language = target.split('-')[0];
  const tierOf = (voice: T): number => {
    const tag = voice.lang.trim().toLowerCase().replace(/_/g, '-');
    if (tag === target) return 0;
    if (tag.startsWith(language)) return 1;
    if (language === 'fa' && isPersianVoice(voice)) return 1;
    return 3;
  };
  const localScore = (voice: T): number =>
    voice.localService === true ? 0 : voice.localService === false ? 2 : 1;
  const defaultScore = (voice: T): number => (voice.default === true ? 0 : 1);
  return voicesFor(voices, locale)
    .map((voice, index) => ({ voice, index }))
    .sort(
      (a, b) =>
        tierOf(a.voice) - tierOf(b.voice) ||
        localScore(a.voice) - localScore(b.voice) ||
        defaultScore(a.voice) - defaultScore(b.voice) ||
        a.index - b.index,
    )
    .map((entry) => entry.voice);
}

/**
 * The visitor's chosen voice when it is still on this device, else the best
 * available match. A stored name from another device or another language is
 * ignored rather than breaking the reading.
 */
export function chosenVoice<T extends VoiceLike>(
  voices: readonly T[],
  locale: string,
  preferredName: string | null,
): T | null {
  if (preferredName) {
    const preferred = voicesFor(voices, locale).find((voice) => voice.name === preferredName);
    if (preferred) return preferred;
  }
  return rankVoicesFor(voices, locale)[0] ?? null;
}

export const VOICE_CHOICE_PREFIX = 'ravanplus.voice-choice.v1';

/** A stored voice name, trimmed and bounded, or null for none. */
export function parseVoiceChoice(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 120 ? trimmed : null;
}

function voiceStorageKey(lang: LocaleCode): string {
  return `${VOICE_CHOICE_PREFIX}.${lang}`;
}

export function readVoiceChoice(lang: LocaleCode): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return parseVoiceChoice(window.localStorage.getItem(voiceStorageKey(lang)));
  } catch {
    return null;
  }
}

export function writeVoiceChoice(lang: LocaleCode, name: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    const key = voiceStorageKey(lang);
    if (name) window.localStorage.setItem(key, name);
    else window.localStorage.removeItem(key);
  } catch {
    // A blocked storage keeps the choice in memory for this visit.
  }
}

/**
 * Splits a long answer into calm spoken pieces.
 *
 * Browser speech engines can cut a long utterance off silently, so an answer is
 * read sentence by sentence, each piece bounded in length. Nothing is rewritten
 * or shortened: the pieces join back to the same text.
 */
export function splitForSpeech(text: string, maxLen = 220): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(40, Math.floor(maxLen));
  if (clean.length <= limit) return [clean];
  const sentences = clean
    .replace(/([.!؟?؛;:])\s+/g, '$1\u0001')
    .split('\u0001')
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  for (const sentence of sentences) {
    if (sentence.length > limit) {
      flush();
      let rest = sentence;
      while (rest.length > limit) {
        let cut = rest.lastIndexOf(' ', limit);
        if (cut < Math.floor(limit * 0.5)) cut = limit;
        const piece = rest.slice(0, cut).trim();
        if (piece) chunks.push(piece);
        rest = rest.slice(cut).trim();
      }
      current = rest;
      continue;
    }
    if (current && `${current} ${sentence}`.length > limit) flush();
    current = current ? `${current} ${sentence}` : sentence;
  }
  flush();
  return chunks;
}

/**
 * Prepares the answer text for speech without changing what the page shows.
 *
 * Markdown markers, links, bare URLs, emoji and code fences are not words and
 * are removed before reading; for Persian, Arabic letter forms and Arabic or
 * Latin digits are written in Persian form so the neural voice pronounces them
 * as Persian. The Persian half-space (ZWNJ) is kept, because it is part of the
 * spelling and the pronunciation.
 */
export function speechTextForTts(text: string, lang: LocaleCode): string {
  let value = text.replace(/\r\n?/g, '\n');
  value = value.replace(/```[^\n]*\n?/g, '\n');
  value = value.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  value = value.replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1');
  value = value.replace(/https?:\/\/\S+/g, ' ');
  value = value.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  value = value.replace(/^\s{0,3}>\s?/gm, '');
  value = value.replace(/^\s{0,3}[-*+•]\s+/gm, '');
  value = value.replace(/^\s*([-*_]\s*){3,}$/gm, ' ');
  value = value.replace(/[*_`~|]/g, ' ');
  value = value.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');
  value = value.replace(/\.{3,}/g, '…');
  if (lang === 'fa') {
    value = value
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/ى/g, 'ی')
      .replace(/[\u0660-\u0669]/g, (digit) =>
        String.fromCharCode(digit.charCodeAt(0) - 0x0660 + 0x06f0),
      )
      .replace(/[0-9]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 48 + 0x06f0));
  }
  return value.replace(/\s+([،؛:!؟?.…])/g, '$1').replace(/\s+/g, ' ').trim();
}

/** A natural pause after a spoken piece, by its closing punctuation. */
export function pauseAfterChunk(previous: string): number {
  const text = previous.trim();
  if (!text) return 80;
  if (/[.!؟?…]$/.test(text)) return 190;
  if (/[؛;:]$/.test(text)) return 130;
  if (/[،,]$/.test(text)) return 95;
  return 115;
}

/**
 * A sentence a visitor can read when a speech engine refuses.
 *
 * Every engine error is shown in the visitor's own language and names what
 * happened; a refused microphone is never covered up with a guess.
 */
export function voiceProblem(code: string | undefined, lang: LocaleCode): string {
  const fa = lang === 'fa';
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return fa
        ? 'اجازه دسترسی به میکروفون داده نشد. در تنظیمات مرورگر اجازه دهید و دوباره تلاش کنید.'
        : 'Microphone access was not allowed. Allow it in the browser settings and try again.';
    case 'no-speech':
      return fa
        ? 'صدایی شنیده نشد. دوباره میکروفون را بزنید و آرام صحبت کنید.'
        : 'No speech was heard. Tap the microphone again and speak slowly.';
    case 'audio-capture':
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return fa
        ? 'میکروفونی پیدا نشد. اتصال یا مجوز میکروفون دستگاه را بررسی کنید.'
        : 'No microphone was found. Check the device microphone and its permission.';
    case 'NotReadableError':
    case 'TrackStartError':
      return fa
        ? 'میکروفون در دست برنامهٔ دیگری است یا در دسترس نیست. آن را ببندید و دوباره تلاش کنید.'
        : 'The microphone is busy or unavailable. Close the other app using it and try again.';
    case 'network':
      return fa
        ? 'تشخیص گفتار به شبکه نیاز دارد و در این لحظه در دسترس نیست. متن را تایپ کنید یا دوباره تلاش کنید.'
        : 'Speech recognition needs a network and is not available just now. Type the message or try again.';
    case 'unsupported':
      return fa
        ? 'این مرورگر تشخیص گفتار ندارد. متن را تایپ کنید؛ پاسخ‌ها هنوز خوانده می‌شوند.'
        : 'This browser has no speech recognition. Type the message; answers can still be read aloud.';
    case 'language-not-supported':
      return fa
        ? 'تشخیص گفتار فارسی روی این دستگاه پشتیبانی نمی‌شود. متن را تایپ کنید یا زبان فارسی را در تنظیمات گفتار دستگاه اضافه کنید.'
        : 'Persian speech recognition is not supported on this device. Type the message or add Persian to the device’s speech settings.';
    case 'synthesis':
      return fa
        ? 'خواندن پاسخ با صدای دستگاه ممکن نشد. متن پاسخ همچنان روی صفحه است.'
        : 'The answer could not be read aloud. The answer stays on screen.';
    default:
      return fa
        ? 'شنیدن یا خواندن صدا ممکن نشد. می‌توانید به جای آن بنویسید.'
        : 'Speech could not start. You can type the message instead.';
  }
}

/** What the visitor is told when the device has no Persian voice to read with. */
export function missingVoiceNote(lang: LocaleCode): string {
  return lang === 'fa'
    ? 'این دستگاه صدای فارسی ندارد؛ پاسخ‌ها نوشته می‌مانند و با زبان دیگر خوانده نمی‌شوند. برای شنیدن، صدای فارسیِ دستگاه را نصب کنید یا صدای سرور کلینیک را فعال کنید.'
    : 'This device has no Persian voice; answers stay written and are not read in another language. Install a Persian device voice or enable the clinic server voice.';
}

/** A server-voice generation failure is about speech only, never the AI answer. */
export function ttsFailureNote(lang: LocaleCode, kind: 'generation' | 'playback' = 'generation'): string {
  if (lang === 'fa') {
    return kind === 'playback'
      ? 'پخش صدای پاسخ ممکن نشد؛ پاسخ روی صفحه است و می‌توانید دوباره بخوانید بفرمایید.'
      : 'صدای فارسی سرور در این لحظه در دسترس نیست؛ پاسخ نوشته می‌شود و گفت‌وگو ادامه دارد.';
  }
  return kind === 'playback'
    ? 'The answer audio could not be played; the answer stays on screen and you can try again.'
    : 'The server Persian voice is unavailable right now; the answer stays written and the conversation continues.';
}
