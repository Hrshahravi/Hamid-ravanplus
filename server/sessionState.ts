/*
 * What this conversation already knows, and what has already been asked.
 *
 * Noor must not interview every person with the same list, and must not ask
 * again what the person already answered. This module reads only the current
 * conversation's messages and extracts a small, bounded summary: mentioned age
 * and age group, themes already raised, and the assistant's own recent
 * questions. It adds one short prompt line; it stores nothing and never sends
 * anything anywhere by itself.
 */
import type { Message } from './aiGateway.ts';
import { ageFromText } from './specialties.ts';
import type { Lang } from './specialties.ts';

export type AgeGroup = 'child' | 'adolescent' | 'adult';

export interface SessionState {
  /** The stated age in years, when the person gave one. */
  age: number | null;
  ageGroup: AgeGroup | null;
  themes: {
    loss: boolean;
    trauma: boolean;
    anxiety: boolean;
    sleep: boolean;
    school: boolean;
    relationship: boolean;
    medication: boolean;
  };
  /** The assistant's recent questions, bounded and de-duplicated. */
  askedQuestions: string[];
  /** How many user messages (including this one) the memory was built from. */
  userTurns: number;
}

const THEME_PATTERNS: Record<keyof SessionState['themes'], RegExp> = {
  loss: /فوت|درگذشت|فقدان|از دست داد|سوگ|مرگ|\b(died|death|grief|lost|bereave|funeral)\b/i,
  trauma: /تروما|تصادف|تجاوز|خشونت|کابوس|فلش ?بک|\b(trauma|ptsd|assault|accident|nightmare|flashback|abuse)\b/i,
  anxiety: /اضطراب|استرس|پنیک|هراس|نگران|\b(anxiety|panic|stress|worry|nervous)\b/i,
  sleep: /خواب|بی.?خوابی|بی.?خواب|\b(sleep|insomnia)\b/i,
  school: /مدرسه|درس|امتحان|کنکور|دانشگاه|املا|معلم|کلاس|تکلیف|\b(school|exam|study|homework|college|teacher)\b/i,
  relationship: /همسر|زوج|رابطه|خانواده|دوست|والد|مادر|پدر|\b(partner|spouse|relationship|family|parent|friend)\b/i,
  medication: /دارو|قرص|دوز|medicat|pill|dose/i,
};

const ageGroupOf = (age: number | null): AgeGroup | null => {
  if (age === null) return null;
  if (age <= 12) return 'child';
  if (age <= 18) return 'adolescent';
  return 'adult';
};

/** A short question from an assistant turn, when it has one. */
function questionFrom(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed) return null;
  const match = /([^.!؟?\n]{4,120}[؟?])/.exec(trimmed);
  if (!match) return null;
  return match[1].trim().slice(0, 120);
}

/** A stored message row as the Worker queries it, newest first. */
export interface StoredHistoryRow {
  sender: string;
  text: string;
}

/**
 * Turns stored rows (newest first, as the Worker queries them) into the
 * chronological conversation context used for memory and specialty routing.
 * Bounded per message; never stores or returns anything beyond the text.
 */
export function chronologicalHistoryFromRows(
  rows: readonly StoredHistoryRow[] | null | undefined,
): { role: 'user' | 'assistant'; content: string }[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .slice()
    .reverse()
    .map((row) => ({
      role: row.sender === 'user' ? ('user' as const) : ('assistant' as const),
      content: String(row.text ?? '').slice(0, 600),
    }));
}

/** Reads the conversation's own messages into a small session state. */
export function sessionStateFor(
  input: string,
  history: readonly Message[] = [],
): SessionState {
  const userTexts = [...history.filter((turn) => turn.role === 'user').map((turn) => turn.content), input];
  const assistantTexts = history.filter((turn) => turn.role === 'assistant').map((turn) => turn.content);
  let age: number | null = null;
  for (let index = userTexts.length - 1; index >= 0 && age === null; index -= 1) {
    age = ageFromText(userTexts[index]);
  }
  const all = userTexts.join('\n');
  const themes = Object.fromEntries(
    Object.entries(THEME_PATTERNS).map(([key, pattern]) => [key, pattern.test(all)]),
  ) as SessionState['themes'];
  const asked: string[] = [];
  for (const text of [...assistantTexts].reverse()) {
    const question = questionFrom(text);
    if (!question) continue;
    if (asked.some((existing) => existing === question)) continue;
    asked.push(question);
    if (asked.length >= 3) break;
  }
  return { age, ageGroup: ageGroupOf(age), themes, askedQuestions: asked, userTurns: userTexts.length };
}

/**
 * One short line for the prompt: what is already known and what not to re-ask.
 * Returns null when the conversation carries nothing to remember yet.
 */
export function sessionStatePrompt(state: SessionState, lang: Lang): string | null {
  const fa = lang === 'fa';
  const known: string[] = [];
  if (state.age !== null) {
    known.push(
      fa
        ? `سن گفته‌شده: ${state.age} سال${state.ageGroup ? ` (${state.ageGroup === 'child' ? 'کودک' : state.ageGroup === 'adolescent' ? 'نوجوان' : 'بزرگسال'})` : ''} — سن را دوباره نپرس.`
        : `Age already stated: ${state.age}${state.ageGroup ? ` (${state.ageGroup})` : ''} — do not ask the age again.`,
    );
  }
  const themeNames: Record<keyof SessionState['themes'], { fa: string; en: string }> = {
    loss: { fa: 'فقدان یا سوگ', en: 'loss or grief' },
    trauma: { fa: 'تروما یا رویداد دشوار', en: 'trauma or a difficult event' },
    anxiety: { fa: 'اضطراب یا استرس', en: 'anxiety or stress' },
    sleep: { fa: 'خواب', en: 'sleep' },
    school: { fa: 'مدرسه یا درس', en: 'school or study' },
    relationship: { fa: 'رابطه یا خانواده', en: 'relationships or family' },
    medication: { fa: 'دارو', en: 'medication' },
  };
  const present = (Object.keys(themeNames) as (keyof SessionState['themes'])[]).filter(
    (key) => state.themes[key],
  );
  if (present.length > 0) {
    known.push(
      fa
        ? `موضوع‌های مطرح‌شده تا حالا: ${present.map((key) => themeNames[key].fa).join('، ')}.`
        : `Themes already raised: ${present.map((key) => themeNames[key].en).join(', ')}.`,
    );
  }
  if (known.length === 0 && state.askedQuestions.length === 0 && state.userTurns < 2) return null;
  const lines: string[] = [
    fa
      ? 'حافظهٔ همین گفت‌وگو (فقط چیزی را که فرد گفته به کار ببر و از خودت نساز):'
      : 'Memory of this conversation (use only what the person said; invent nothing):',
    ...known.map((entry) => `- ${entry}`),
  ];
  if (state.userTurns >= 2) {
    lines.push(
      fa
        ? '- اگر گفتهٔ تازه با چیزی که قبلاً گفته ناسازگار است، با ملایمت و بدون بازجویی بپرس کدام را می‌گوید.'
        : '- If the new statement conflicts with something said earlier, gently check which is meant without interrogating.',
    );
  }
  if (state.askedQuestions.length > 0) {
    lines.push(
      fa
        ? `- پرسش‌هایی که قبلاً پرسیده‌ای؛ آن‌ها را عیناً تکرار نکن: ${state.askedQuestions.join(' | ')}`
        : `- Questions you already asked; do not repeat them word for word: ${state.askedQuestions.join(' | ')}`,
    );
  }
  lines.push(
    fa
      ? '- هر بار یک پرسش مفید بپرس و اگر پاسخ روشن است دوباره نپرس.'
      : '- Ask one useful question at a time and do not re-ask something already answered.',
  );
  return lines.join('\n');
}
