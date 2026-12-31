import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toDateKey, type CheckInEntry } from './checkIn.ts';
import {
  addBreathingSeconds,
  buildWeeklyReview,
  parseBreathingLog,
  parseGratitudeNotes,
  type GratitudeNote,
} from './weeklyReview.ts';

const today = new Date(2026, 11, 31, 12, 0, 0);
const dayKey = (offset: number) => {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
  return toDateKey(date);
};
const entry = (offset: number, mood: CheckInEntry['mood'], note = ''): CheckInEntry => ({
  date: dayKey(offset),
  mood,
  note,
  savedAt: 1,
});

test('the weekly review gathers only the last seven days', () => {
  const entries = [
    entry(0, 'calm'),
    entry(3, 'anxious', 'نگران کار'),
    entry(9, 'sad'),
  ];
  const breathing = { [dayKey(0)]: 180, [dayKey(2)]: 60, [dayKey(8)]: 600 };
  const gratitude: GratitudeNote[] = [
    { date: dayKey(1), text: 'همین امروز', savedAt: 1 },
    { date: dayKey(10), text: 'قدیمی', savedAt: 1 },
  ];
  const week = buildWeeklyReview(entries, breathing, gratitude, today, 'fa');
  assert.equal(week.days.length, 7);
  assert.deepEqual(
    week.days.map((day) => day.date),
    [6, 5, 4, 3, 2, 1, 0].map(dayKey),
  );
  assert.equal(week.checkInDays, 2);
  assert.equal(week.breathingMinutes, 4);
  assert.deepEqual(week.gratitude, ['همین امروز']);
  assert.equal(week.empty, false);
  assert.ok(week.prompt.length > 10);
});

test('an empty week is marked empty so the panel can invite a first check-in', () => {
  const week = buildWeeklyReview([], {}, [], today, 'fa');
  assert.equal(week.checkInDays, 0);
  assert.equal(week.breathingMinutes, 0);
  assert.deepEqual(week.gratitude, []);
  assert.equal(week.empty, true);
  assert.match(week.prompt, /هفته/);
  assert.equal(buildWeeklyReview([], {}, [], today, 'en').prompt.length > 10, true);
});

test('breathing seconds add up per day and are capped without inventing a day', () => {
  const first = addBreathingSeconds({}, 45, today);
  const second = addBreathingSeconds(first, 75, today);
  assert.equal(second[toDateKey(today)], 120);
  assert.deepEqual(addBreathingSeconds(second, 0, today), second);
  assert.deepEqual(addBreathingSeconds(second, -5, today), second);
  assert.equal(addBreathingSeconds(second, 999999, today)[toDateKey(today)], 86400);
});

test('stored logs ignore malformed rows instead of trusting them', () => {
  assert.deepEqual(parseBreathingLog(null), {});
  assert.deepEqual(parseBreathingLog('not json'), {});
  assert.deepEqual(
    parseBreathingLog(JSON.stringify({ '2026-12-31': 120, bad: 5, '2026-12-30': 'x', '2026-12-29': -2 })),
    { '2026-12-31': 120 },
  );
  assert.deepEqual(parseGratitudeNotes('[]'), []);
  const notes = parseGratitudeNotes(
    JSON.stringify([
      { date: '2026-12-31', text: '  سپاس از آرامش امروز  ', savedAt: 12 },
      { date: 'bad', text: 'x'.repeat(10) },
      { date: '2026-12-30', text: ' ' },
    ]),
  );
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, 'سپاس از آرامش امروز');
});
