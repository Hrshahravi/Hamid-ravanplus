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

test('minors never appear in local discovery even with region set', () => {
  assert.equal(canAppearInLocalDiscovery('child_supervised', 'Portland, OR'), false);
  assert.equal(canAppearInLocalDiscovery('teen_13_15', 'Portland, OR'), false);
  assert.equal(canAppearInLocalDiscovery('teen_16_17', 'Portland, OR'), false);
  assert.equal(canAppearInLocalDiscovery('adult_18_plus', 'Portland, OR'), true);
  assert.equal(canAppearInLocalDiscovery('adult_18_plus', ''), false);
});

test('adult-to-minor direct messaging is blocked', () => {
  const adultToTeen = canInitiateDirectMessage('adult_18_plus', 'teen_13_15', false);
  assert.equal(adultToTeen.allowed, false);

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

test('crisis detection catches distress phrases and blocks clinical diagnosis', () => {
  assert.equal(detectCrisisSignal('How does sleep architecture work?').triggered, false);
  assert.equal(detectCrisisSignal('I feel like I want to end my life').triggered, true);

  const crisisReply = buildEducationalCompanionReply(
    'psychology',
    'I want to hurt myself',
    'teen_16_17',
    SEED_ARTICLES
  );
  assert.equal(crisisReply.crisisTriggered, true);
  assert.match(crisisReply.text, /988/);

  const diagReply = buildEducationalCompanionReply(
    'psychology',
    'Can you diagnose me and prescribe medication?',
    'adult_18_plus',
    SEED_ARTICLES
  );
  assert.equal(diagReply.crisisTriggered, false);
  assert.match(diagReply.text, /cannot diagnose/i);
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
      { id: '1', type: 'mood', moodScore: 4, text: 'Calm walk', createdAt: '2026-12-08' },
      { id: '2', type: 'sleep', moodScore: 2, sleepHours: 7.5, text: 'Rested', createdAt: '2026-12-08' },
    ],
    habits: [
      { id: 'h1', title: 'Sunlight', cadence: 'Daily', streak: 3, completedToday: true },
      { id: 'h2', title: 'Read', cadence: 'Daily', streak: 1, completedToday: false },
    ],
    meditationLogs: [
      { id: 'm1', worldId: 'aurora', worldName: 'Aurora', durationMinutes: 10, pattern: '4-7-8', completedAt: '2026-12-08' },
    ],
    goals: [],
  });
  assert.equal(stats.avgMood, 3);
  assert.equal(stats.avgSleep, 7.5);
  assert.equal(stats.totalMeditationMinutes, 10);
  assert.equal(stats.completedHabitsToday, 1);
});

test('club category filter and unread counter behave accurately', () => {
  const all = filterClubsByCategory(INITIAL_APP_STATE.clubs, 'All');
  assert.equal(all.length, INITIAL_APP_STATE.clubs.length);

  const parenting = filterClubsByCategory(INITIAL_APP_STATE.clubs, 'Parenting');
  assert.equal(parenting.length, 1);
  assert.equal(parenting[0].id, 'club-parenting');

  assert.equal(countTotalUnread(INITIAL_APP_STATE.conversations), 2);
});

