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
  return (
    /^fa(\b|-|$)/i.test(voice.lang) ||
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
  const target = locale.toLowerCase();
  const language = target.split('-')[0];
  const exact = voices.find((voice) => voice.lang.toLowerCase() === target);
  if (exact) return exact;
  const same = voices.find((voice) => voice.lang.toLowerCase().startsWith(language));
  if (same) return same;
  if (target === 'fa-ir') return voices.find(isPersianVoice) ?? null;
  return null;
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
      return fa
        ? 'اجازه دسترسی به میکروفون داده نشد. در تنظیمات مرورگر اجازه دهید و دوباره تلاش کنید.'
        : 'Microphone access was not allowed. Allow it in the browser settings and try again.';
    case 'no-speech':
      return fa
        ? 'صدایی شنیده نشد. دوباره میکروفون را بزنید و آرام صحبت کنید.'
        : 'No speech was heard. Tap the microphone again and speak slowly.';
    case 'audio-capture':
      return fa
        ? 'میکروفونی پیدا نشد. اتصال یا مجوز میکروفون دستگاه را بررسی کنید.'
        : 'No microphone was found. Check the device microphone and its permission.';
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
    ? 'این دستگاه صدای فارسی ندارد؛ خواندن با صدای پیش‌فرض مرورگر انجام می‌شود و ممکن است درست تلفظ نشود.'
    : 'This device has no Persian voice; the answer is read with the browser default voice and may be pronounced incorrectly.';
}
