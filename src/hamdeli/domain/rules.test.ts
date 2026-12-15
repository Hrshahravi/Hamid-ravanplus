import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEducationalCompanionReply,
  calculateBreathingPhase,
  canAppearInLocalDiscovery,
  canInitiateDirectMessage,
  canJoinClub,
  computeWellnessStats,
  countTotalUnread,
  detectCrisisSignal,
  filterClubsByCategory,
  hasClubPermission,
} from './rules';
import { INITIAL_APP_STATE, SEED_ARTICLES } from './seedData';
import { faClock, faCount, faNum, faPct } from '../fa';

test('minors never appear in local discovery even with region set', () => {
  assert.equal(canAppearInLocalDiscovery('child_supervised', 'پورتلند، اورگان'), false);
  assert.equal(canAppearInLocalDiscovery('teen_13_15', 'پورتلند، اورگان'), false);
  assert.equal(canAppearInLocalDiscovery('teen_16_17', 'پورتلند، اورگان'), false);
  assert.equal(canAppearInLocalDiscovery('adult_18_plus', 'پورتلند، اورگان'), true);
  assert.equal(canAppearInLocalDiscovery('adult_18_plus', ''), false);
});

test('adult-to-minor direct messaging is blocked, in Persian', () => {
  const adultToTeen = canInitiateDirectMessage('adult_18_plus', 'teen_13_15', false);
  assert.equal(adultToTeen.allowed, false);
  assert.match(adultToTeen.reason ?? '', /نوجوان/);

  const teenToTeen = canInitiateDirectMessage('teen_13_15', 'teen_16_17', false);
  assert.equal(teenToTeen.allowed, true);

  const childBlocked = canInitiateDirectMessage('child_supervised', 'teen_13_15', true);
  assert.equal(childBlocked.allowed, false);
});

test('club age gating and 6-tier RBAC permissions behave accurately', () => {
  assert.equal(canJoinClub('teen_13_15', 'adult_18_plus'), false);
  assert.equal(canJoinClub('teen_16_17', 'teen_13_15'), true);
  assert.equal(hasClubPermission('guest', 'post'), false);
  assert.equal(hasClubPermission('member', 'post'), true);
  assert.equal(hasClubPermission('member', 'moderate'), false);
  assert.equal(hasClubPermission('moderator', 'moderate'), true);
  assert.equal(hasClubPermission('admin', 'manage_channels'), true);
  assert.equal(hasClubPermission('admin', 'manage_roles'), false);
  assert.equal(hasClubPermission('owner', 'manage_roles'), true);
});

test('crisis detection catches Persian and English distress phrases and blocks diagnosis', () => {
  assert.equal(detectCrisisSignal('معماری خواب چگونه کار می‌کند؟').triggered, false);
  assert.equal(detectCrisisSignal('احساس می‌کنم می‌خواهم به زندگی‌ام پایان بدهم').triggered, true);
  assert.equal(detectCrisisSignal('می‌خواهم خودم را بکشم').triggered, true);
  assert.equal(detectCrisisSignal('I feel like I want to end my life').triggered, true);

  const crisisReply = buildEducationalCompanionReply(
    'psychology',
    'می‌خواهم خودم را بکشم',
    'teen_16_17',
    SEED_ARTICLES
  );
  assert.equal(crisisReply.crisisTriggered, true);
  assert.match(crisisReply.text, /988/);
  assert.match(crisisReply.text, /فوری/);

  const diagReply = buildEducationalCompanionReply(
    'psychology',
    'می‌شود بیماری را تشخیص بدهی و دارو تجویز کنی؟',
    'adult_18_plus',
    SEED_ARTICLES
  );
  assert.equal(diagReply.crisisTriggered, false);
  assert.match(diagReply.text, /تشخیص دهم/);
});

test('breathing phase math cycles smoothly across box and 4-7-8 cadences', () => {
  const start = calculateBreathingPhase(0, 'box_4444');
  assert.equal(start.phase, 'Inhale');
  const hold = calculateBreathingPhase(5, 'box_4444');
  assert.equal(hold.phase, 'Hold');
  const exhale = calculateBreathingPhase(12, 'calm_478');
  assert.equal(exhale.phase, 'Exhale');
});

test('wellness stats compute averages and meditation totals cleanly', () => {
  const stats = computeWellnessStats({
    journals: [
      { id: '1', type: 'mood', moodScore: 4, text: 'قدم آرام', createdAt: '۱۴۰۵-۰۹-۱۷' },
      { id: '2', type: 'sleep', moodScore: 2, sleepHours: 7.5, text: 'استراحت', createdAt: '۱۴۰۵-۰۹-۱۷' },
    ],
    habits: [
      { id: 'h1', title: 'نور صبحگاهی', cadence: 'روزانه', streak: 3, completedToday: true },
      { id: 'h2', title: 'مطالعه', cadence: 'روزانه', streak: 1, completedToday: false },
    ],
    meditationLogs: [
      { id: 'm1', worldId: 'aurora', worldName: 'شفق قطبی', durationMinutes: 10, pattern: '۴-۷-۸', completedAt: '۱۴۰۵-۰۹-۱۷' },
    ],
    goals: [],
  });
  assert.equal(stats.avgMood, 3);
  assert.equal(stats.avgSleep, 7.5);
  assert.equal(stats.totalMeditationMinutes, 10);
  assert.equal(stats.completedHabitsToday, 1);
});

test('club category filter and unread counter behave accurately in Persian', () => {
  const all = filterClubsByCategory(INITIAL_APP_STATE.clubs, 'همه');
  assert.equal(all.length, INITIAL_APP_STATE.clubs.length);

  const sleep = filterClubsByCategory(INITIAL_APP_STATE.clubs, 'خواب');
  assert.equal(sleep.length, 2);
  assert.ok(sleep.some((c) => c.id === 'club-mindful'));

  const parenting = filterClubsByCategory(INITIAL_APP_STATE.clubs, 'فرزندپروری');
  assert.equal(parenting.length, 1);
  assert.equal(parenting[0].id, 'club-parenting');

  assert.equal(countTotalUnread(INITIAL_APP_STATE.conversations), 2);
});

test('user-facing numbers and dates use Persian numerals', () => {
  assert.equal(faNum(418), '۴۱۸');
  assert.equal(faCount(2), '۲');
  assert.equal(faPct(48), '۴۸٪');
  assert.equal(faClock(65), '۰۱:۰۵');
  assert.equal(faNum('2026-12-15'), '۲۰۲۶-۱۲-۱۵');
});
