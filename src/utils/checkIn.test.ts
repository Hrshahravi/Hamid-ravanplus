import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFriendAction } from './companionEngine';
import {
  CheckInEntry,
  computeStreak,
  isReminderDue,
  lastNDays,
  normalizeReminder,
  parseEntries,
  parseReminder,
  upsertCheckIn,
} from './checkIn';

const entry = (date: string, mood: CheckInEntry['mood'] = 'calm', note = ''): CheckInEntry => ({
  date,
  mood,
  note,
  savedAt: 1,
});

test('upsertCheckIn keeps one entry per day, newest first, and trims notes', () => {
  let list = upsertCheckIn([], entry('2026-03-01', 'sad', '  tough day  '));
  list = upsertCheckIn(list, entry('2026-03-02', 'calm'));
  list = upsertCheckIn(list, entry('2026-03-01', 'radiant', 'better'));
  assert.equal(list.length, 2);
  assert.equal(list[0].date, '2026-03-02');
  assert.equal(list[1].mood, 'radiant');
  assert.equal(list[1].note, 'better');
  assert.equal(upsertCheckIn([], entry('2026-03-01', 'sad', '  hi  '))[0].note, 'hi');
});

test('computeStreak counts consecutive days and tolerates today not logged yet', () => {
  const today = new Date(2026, 2, 10);
  const logged = ['2026-03-10', '2026-03-09', '2026-03-08', '2026-03-06'].map((d) => entry(d));
  assert.equal(computeStreak(logged, today), 3);

  const notToday = ['2026-03-09', '2026-03-08'].map((d) => entry(d));
  assert.equal(computeStreak(notToday, today), 2);

  assert.equal(computeStreak([], today), 0);
  assert.equal(computeStreak([entry('2026-03-01')], today), 0);
});

test('lastNDays returns n days oldest first with matching entries', () => {
  const today = new Date(2026, 2, 10);
  const days = lastNDays([entry('2026-03-09', 'anxious')], today, 7);
  assert.equal(days.length, 7);
  assert.equal(days[0].date, '2026-03-04');
  assert.equal(days[6].date, '2026-03-10');
  assert.equal(days[5].entry?.mood, 'anxious');
  assert.equal(days[6].entry, undefined);
});

test('reminder fires once per day, only after its time, and not once logged', () => {
  const settings = { enabled: true, time: '20:00', lastFired: '' };
  const before = new Date(2026, 2, 10, 19, 59);
  const after = new Date(2026, 2, 10, 20, 0);
  assert.equal(isReminderDue(settings, before, false), false);
  assert.equal(isReminderDue(settings, after, false), true);
  assert.equal(isReminderDue(settings, after, true), false);
  assert.equal(isReminderDue({ ...settings, lastFired: '2026-03-10' }, after, false), false);
  assert.equal(isReminderDue({ ...settings, enabled: false }, after, false), false);
});

test('normalizeReminder avoids instant firing for a time that has already passed', () => {
  const now = new Date(2026, 2, 10, 21, 0);
  const passed = normalizeReminder({ enabled: true, time: '20:00', lastFired: '' }, now);
  assert.equal(passed.lastFired, '2026-03-10');
  const later = normalizeReminder({ enabled: true, time: '22:00', lastFired: '2026-03-10' }, now);
  assert.equal(later.lastFired, '');
});

test('stored data is validated defensively', () => {
  assert.deepEqual(parseEntries('not json'), []);
  assert.deepEqual(parseEntries('{"a":1}'), []);
  const parsed = parseEntries(
    JSON.stringify([
      { date: '2026-03-01', mood: 'calm', note: 'ok', savedAt: 5 },
      { date: 'bad', mood: 'calm' },
      { date: '2026-03-02', mood: 'unknown' },
    ]),
  );
  assert.equal(parsed.length, 1);
  assert.equal(parseReminder('garbage').enabled, false);
  assert.equal(parseReminder(JSON.stringify({ enabled: true, time: '07:30' })).time, '07:30');
  assert.equal(parseReminder(JSON.stringify({ enabled: true, time: 'x' })).time, '20:00');
});

test('applyFriendAction only allows valid transitions', () => {
  assert.equal(applyFriendAction('none', 'send'), 'pending');
  assert.equal(applyFriendAction('pending', 'cancel'), 'none');
  assert.equal(applyFriendAction('incoming', 'accept'), 'connected');
  assert.equal(applyFriendAction('incoming', 'decline'), 'none');
  assert.equal(applyFriendAction('connected', 'remove'), 'none');
  // Invalid transitions never change state
  assert.equal(applyFriendAction('connected', 'send'), 'connected');
  assert.equal(applyFriendAction('connected', 'cancel'), 'connected');
  assert.equal(applyFriendAction('none', 'remove'), 'none');
  assert.equal(applyFriendAction('pending', 'accept'), 'pending');
});


test('companion routes self-harm language to urgent professional help, in English and Persian', async () => {
  const { generateCompanionReply, isCrisisText } = await import('./companionEngine');
  assert.equal(isCrisisText('I want to die'), true);
  assert.equal(isCrisisText('خودکشی'), true);
  assert.equal(isCrisisText('I am tired after work'), false);

  const en = generateCompanionReply('I want to kill myself', 'sad', null, 'en');
  assert.equal(en.urgent, true);
  assert.equal(en.suggestedSchedule, undefined);
  assert.ok(en.text.includes('emergency'));

  const fa = generateCompanionReply('به خودکشی فکر می‌کنم', 'sad', null, 'fa');
  assert.equal(fa.urgent, true);
  assert.equal(fa.suggestedSchedule, undefined);

  // Ordinary sleep talk still gets the normal wellness reply
  assert.equal(generateCompanionReply('I cannot sleep', 'calm', null, 'en').urgent, undefined);
});
