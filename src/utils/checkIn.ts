import { MoodId } from '../types/mindsync';

/**
 * Daily check-in helpers. Everything here is stored only in the user's own
 * browser (localStorage); nothing is ever sent to a server.
 */

export interface CheckInEntry {
  /** Local calendar day, YYYY-MM-DD */
  date: string;
  mood: MoodId;
  note: string;
  savedAt: number;
}

export interface ReminderSettings {
  enabled: boolean;
  /** Local time, HH:MM (24h) */
  time: string;
  /** Day key the reminder last fired, so it fires once per day */
  lastFired: string;
}

export const CHECKIN_STORAGE_KEY = 'ravanplus.checkins.v1';
export const REMINDER_STORAGE_KEY = 'ravanplus.checkin-reminder.v1';
export const CHECKIN_NOTE_MAX = 280;
export const CHECKIN_HISTORY_CAP = 60;

const VALID_MOODS: MoodId[] = ['radiant', 'calm', 'anxious', 'sad', 'overwhelmed'];

export const DEFAULT_REMINDER: ReminderSettings = {
  enabled: false,
  time: '20:00',
  lastFired: '',
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toClock(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Replaces any entry for the same day, newest first, capped. */
export function upsertCheckIn(entries: CheckInEntry[], entry: CheckInEntry): CheckInEntry[] {
  const next = entries.filter((e) => e.date !== entry.date);
  next.push({
    ...entry,
    note: entry.note.trim().slice(0, CHECKIN_NOTE_MAX),
  });
  next.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return next.slice(0, CHECKIN_HISTORY_CAP);
}

/** Consecutive days with a check-in, ending today (or yesterday if today is not logged yet). */
export function computeStreak(entries: CheckInEntry[], today: Date): number {
  const days = new Set(entries.map((e) => e.date));
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (days.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** The last `n` calendar days, oldest first, each with its entry when one exists. */
export function lastNDays(
  entries: CheckInEntry[],
  today: Date,
  n: number,
): { date: string; entry?: CheckInEntry }[] {
  const byDate = new Map(entries.map((e) => [e.date, e] as const));
  const out: { date: string; entry?: CheckInEntry }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = toDateKey(d);
    out.push({ date: key, entry: byDate.get(key) });
  }
  return out;
}

export function isReminderDue(
  settings: ReminderSettings,
  now: Date,
  hasLoggedToday: boolean,
): boolean {
  if (!settings.enabled || hasLoggedToday) return false;
  if (settings.lastFired === toDateKey(now)) return false;
  return toClock(now) >= settings.time;
}

/**
 * After enabling or changing the time: do not fire immediately for a time that
 * has already passed today; do fire later today for a time that has not.
 */
export function normalizeReminder(settings: ReminderSettings, now: Date): ReminderSettings {
  if (!settings.enabled) return settings;
  return toClock(now) >= settings.time
    ? { ...settings, lastFired: toDateKey(now) }
    : { ...settings, lastFired: '' };
}

export function parseEntries(raw: string | null): CheckInEntry[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const out: CheckInEntry[] = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(rec.date) &&
        typeof rec.mood === 'string' &&
        (VALID_MOODS as string[]).includes(rec.mood)
      ) {
        out.push({
          date: rec.date,
          mood: rec.mood as MoodId,
          note: typeof rec.note === 'string' ? rec.note.slice(0, CHECKIN_NOTE_MAX) : '',
          savedAt: typeof rec.savedAt === 'number' ? rec.savedAt : 0,
        });
      }
    }
    return out.slice(0, CHECKIN_HISTORY_CAP);
  } catch {
    return [];
  }
}

export function parseReminder(raw: string | null): ReminderSettings {
  if (!raw) return DEFAULT_REMINDER;
  try {
    const rec = JSON.parse(raw) as Partial<ReminderSettings> | null;
    if (!rec || typeof rec !== 'object') return DEFAULT_REMINDER;
    return {
      enabled: rec.enabled === true,
      time: typeof rec.time === 'string' && /^\d{2}:\d{2}$/.test(rec.time) ? rec.time : '20:00',
      lastFired: typeof rec.lastFired === 'string' ? rec.lastFired : '',
    };
  } catch {
    return DEFAULT_REMINDER;
  }
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadEntries(): CheckInEntry[] {
  return parseEntries(storage()?.getItem(CHECKIN_STORAGE_KEY) ?? null);
}

/** Returns false when the browser refused to store (private mode, quota, blocked). */
export function saveEntries(entries: CheckInEntry[]): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function clearEntries(): void {
  try {
    storage()?.removeItem(CHECKIN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadReminder(): ReminderSettings {
  return parseReminder(storage()?.getItem(REMINDER_STORAGE_KEY) ?? null);
}

/** Removes the reminder from this device; used by "delete everything". */
export function clearReminder(): void {
  try {
    storage()?.removeItem(REMINDER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveReminder(settings: ReminderSettings): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
