import { lastNDays, toDateKey, type CheckInEntry } from './checkIn';

/*
 * The private weekly review: last seven days of this browser's own data.
 *
 * Check-ins come from the existing check-in store, breathing minutes from the
 * small local breathing log recorded when a breathing session ends, and
 * gratitude notes from a local list the visitor writes in the review itself.
 * Nothing here reads the network or writes anywhere but localStorage.
 */
export const BREATHING_LOG_KEY = 'ravanplus.breathing.v1';
export const GRATITUDE_LOG_KEY = 'ravanplus.gratitude-notes.v1';
export const GRATITUDE_NOTE_MAX = 200;
export const GRATITUDE_CAP = 60;
export const GRATITUDE_MIN = 2;
const SECONDS_PER_DAY_CAP = 86400;

export interface GratitudeNote {
  date: string;
  text: string;
  savedAt: number;
}

/** Day key (YYYY-MM-DD) to seconds breathed that day. */
export type BreathingLog = Record<string, number>;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function parseBreathingLog(raw: string | null): BreathingLog {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: BreathingLog = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (!DAY_KEY.test(key) || typeof value !== 'number' || !Number.isFinite(value)) continue;
      const seconds = Math.floor(value);
      if (seconds > 0) out[key] = Math.min(SECONDS_PER_DAY_CAP, seconds);
    }
    return out;
  } catch {
    return {};
  }
}

export function addBreathingSeconds(log: BreathingLog, seconds: number, day: Date): BreathingLog {
  const whole = Math.floor(seconds);
  if (!Number.isFinite(whole) || whole <= 0) return log;
  const key = toDateKey(day);
  return { ...log, [key]: Math.min(SECONDS_PER_DAY_CAP, (log[key] ?? 0) + whole) };
}

export function readBreathingLog(): BreathingLog {
  return parseBreathingLog(storage()?.getItem(BREATHING_LOG_KEY) ?? null);
}

export function recordBreathingSeconds(seconds: number, day = new Date()): BreathingLog {
  const next = addBreathingSeconds(readBreathingLog(), seconds, day);
  try {
    storage()?.setItem(BREATHING_LOG_KEY, JSON.stringify(next));
  } catch {
    // A blocked storage keeps the count for this visit only.
  }
  return next;
}

export function parseGratitudeNotes(raw: string | null): GratitudeNote[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const out: GratitudeNote[] = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.date !== 'string' || !DAY_KEY.test(rec.date)) continue;
      if (typeof rec.text !== 'string') continue;
      const text = rec.text.trim().slice(0, GRATITUDE_NOTE_MAX);
      if (text.length < GRATITUDE_MIN) continue;
      out.push({
        date: rec.date,
        text,
        savedAt: typeof rec.savedAt === 'number' ? rec.savedAt : 0,
      });
    }
    return out.slice(0, GRATITUDE_CAP);
  } catch {
    return [];
  }
}

export function readGratitudeNotes(): GratitudeNote[] {
  return parseGratitudeNotes(storage()?.getItem(GRATITUDE_LOG_KEY) ?? null);
}

/** Adds today's gratitude note, replacing any note already kept for that day. */
export function upsertGratitudeNote(
  notes: readonly GratitudeNote[],
  text: string,
  day: Date,
): GratitudeNote[] {
  const trimmed = text.trim().slice(0, GRATITUDE_NOTE_MAX);
  if (trimmed.length < GRATITUDE_MIN) return [...notes].slice(0, GRATITUDE_CAP);
  const date = toDateKey(day);
  return [{ date, text: trimmed, savedAt: Date.now() }, ...notes.filter((note) => note.date !== date)].slice(
    0,
    GRATITUDE_CAP,
  );
}

export function recordGratitudeNote(text: string, day = new Date()): GratitudeNote[] {
  const trimmed = text.trim().slice(0, GRATITUDE_NOTE_MAX);
  const current = readGratitudeNotes();
  if (trimmed.length < GRATITUDE_MIN) return current;
  const next = upsertGratitudeNote(current, trimmed, day);
  try {
    storage()?.setItem(GRATITUDE_LOG_KEY, JSON.stringify(next));
  } catch {
    // A blocked storage keeps the note in memory for this visit only.
  }
  return next;
}

export interface WeeklyDay {
  date: string;
  mood: CheckInEntry['mood'] | null;
  note: string;
  breathingSeconds: number;
}

export interface WeeklyReviewData {
  days: WeeklyDay[];
  checkInDays: number;
  breathingMinutes: number;
  gratitude: string[];
  prompt: string;
  /** True when the whole week holds no check-in, breathing minutes or gratitude. */
  empty: boolean;
}

const PROMPTS_FA = [
  'این هفته کدام لحظه بود که کمی راحت‌تر نفس کشیدی؟',
  'چه چیز کوچکی این هفته کمکت کرد که روزت را ادامه بدهی؟',
  'اگر بخواهی با مهربانی با خودت حرف بزنی، این هفته به چه چیزی نیاز داشتی؟',
  'کدام کار کوچک را می‌توانی این هفته فقط برای آرام‌شدن خودت انجام دهی؟',
];

const PROMPTS_EN = [
  'Which moment this week did you breathe a little more easily?',
  'What small thing helped you get through a day this week?',
  'If you spoke kindly to yourself, what did you need this week?',
  'What one small act could you do this week just to settle yourself?',
];

function promptFor(today: Date, lang: 'fa' | 'en'): string {
  const dayNumber = Math.floor(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000,
  );
  const list = lang === 'fa' ? PROMPTS_FA : PROMPTS_EN;
  return list[Math.abs(dayNumber) % list.length];
}

export function buildWeeklyReview(
  entries: readonly CheckInEntry[],
  breathing: BreathingLog,
  gratitude: readonly GratitudeNote[],
  today: Date,
  lang: 'fa' | 'en',
): WeeklyReviewData {
  const days = lastNDays([...entries], today, 7).map(({ date, entry }) => ({
    date,
    mood: entry?.mood ?? null,
    note: entry?.note ?? '',
    breathingSeconds: Math.max(0, Math.min(SECONDS_PER_DAY_CAP, Math.floor(breathing[date] ?? 0))),
  }));
  const checkInDays = days.filter((day) => day.mood !== null).length;
  const totalSeconds = days.reduce((sum, day) => sum + day.breathingSeconds, 0);
  const weekDays = new Set(days.map((day) => day.date));
  const weekGratitude = gratitude
    .filter((note) => weekDays.has(note.date) && note.text.trim().length > 0)
    .slice(0, 5)
    .map((note) => note.text.trim());
  const empty = checkInDays === 0 && totalSeconds === 0 && weekGratitude.length === 0;
  return {
    days,
    checkInDays,
    breathingMinutes: Math.floor(totalSeconds / 60),
    gratitude: weekGratitude,
    prompt: promptFor(today, lang),
    empty,
  };
}
