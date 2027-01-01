import type { LocaleCode } from '../types/mindsync';

/**
 * Noor's opening line. Persian is the product's first language, so the Persian
 * text is the source and the English line the optional translation.
 */
export const NOOR_WELCOME_FA =
  'سلام، من نور هستم. روان‌شناس هوش مصنوعی روان‌پلاس. اینجا می‌تونی با خیال راحت درباره احساسات، نگرانی‌ها و مسائل زندگی‌ات صحبت کنی. من با دقت به حرف‌هات گوش می‌دم. دوست داری از کجا شروع کنیم؟';

export const NOOR_WELCOME_EN =
  'Hello, I am Noor, RavanPlus’s AI psychologist. Here you can talk freely about your feelings, worries and the things going on in your life. I listen carefully to what you say. Where would you like to start?';

export function noorWelcome(lang: LocaleCode): string {
  return lang === 'fa' ? NOOR_WELCOME_FA : NOOR_WELCOME_EN;
}
