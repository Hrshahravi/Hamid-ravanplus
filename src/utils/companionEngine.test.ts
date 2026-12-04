import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLINICAL_PATHWAYS,
  INITIAL_AUDIO_ROOMS,
  INITIAL_GRATITUDE_WALL,
  INITIAL_SOCIAL_FEED,
} from '../data/platformsData';
import { ScheduleItem } from '../types/mindsync';
import {
  addGratitudeNote,
  addSocialComment,
  applyScheduleAction,
  computeSpatialCoordinates,
  createAudioRoom,
  createSocialPost,
  filterGratitudePosts,
  filterPathways,
  filterSocialPosts,
  generateCompanionReply,
  getBreathingPhase,
  getMoodRecommendation,
  nextFriendStatus,
} from './companionEngine';

test('getMoodRecommendation returns matching mood preset and soundscape', () => {
  const anxious = getMoodRecommendation('anxious');
  assert.equal(anxious.id, 'anxious');
  assert.equal(anxious.recommendedSoundscapeId, 'deep-ocean');
  assert.equal(anxious.recommendedPathwayId, 'anxiety-panic');
});

test('filterPathways filters accurately by search query and category group', () => {
  const adhdMatches = filterPathways(CLINICAL_PATHWAYS, 'adhd', 'all');
  assert.equal(adhdMatches.length, 1);
  assert.equal(adhdMatches[0].id, 'neurodivergence-adhd');

  const sleepCategory = filterPathways(CLINICAL_PATHWAYS, '', 'cognitive-sleep');
  assert.equal(sleepCategory.length, 3);

  const emptyResult = filterPathways(CLINICAL_PATHWAYS, 'nonexistent-query-xyz', 'all');
  assert.equal(emptyResult.length, 0);
});

test('computeSpatialCoordinates maps directional buttons and 360 azimuth to stereo pan', () => {
  const left = computeSpatialCoordinates('left');
  assert.equal(left.pan, -1);
  assert.equal(left.azimuthDeg, 270);

  const right = computeSpatialCoordinates('right');
  assert.equal(right.pan, 1);
  assert.equal(right.azimuthDeg, 90);

  const above = computeSpatialCoordinates('above');
  assert.ok(above.cutoffHz > computeSpatialCoordinates('below').cutoffHz);
});

test('generateCompanionReply adapts empathetically and suggests actionable schedule', () => {
  const sleepReply = generateCompanionReply('I cannot sleep because my mind is racing', 'anxious');
  assert.equal(sleepReply.sender, 'companion');
  assert.ok(sleepReply.suggestedSchedule);
  assert.equal(sleepReply.suggestedSchedule?.category, 'Routine');
});

test('applyScheduleAction handles accept, complete, reschedule, add, and remove cleanly', () => {
  const seed: ScheduleItem[] = [
    {
      id: 's1',
      title: 'Evening Breathing Reset',
      timeSlot: 'Today · 20:00',
      cadence: 'Daily',
      category: 'Breathing',
      status: 'proposed',
      source: 'ai-agent',
    },
  ];

  const accepted = applyScheduleAction(seed, { type: 'accept', id: 's1' });
  assert.equal(accepted[0].status, 'accepted');

  const rescheduled = applyScheduleAction(accepted, {
    type: 'reschedule',
    id: 's1',
    nextTimeSlot: 'Tomorrow · 09:00',
  });
  assert.equal(rescheduled[0].timeSlot, 'Tomorrow · 09:00');

  const completed = applyScheduleAction(rescheduled, { type: 'complete', id: 's1' });
  assert.equal(completed[0].status, 'completed');

  const added = applyScheduleAction(completed, {
    type: 'add',
    title: 'Gratitude Journaling',
    timeSlot: 'Daily · 21:30',
    cadence: 'Daily',
    category: 'Reflection',
    source: 'user',
  });
  assert.equal(added.length, 2);

  const removed = applyScheduleAction(added, { type: 'remove', id: 's1' });
  assert.equal(removed.length, 1);
});

test('addGratitudeNote validates empty/short messages and prepends valid anonymous notes', () => {
  const invalid = addGratitudeNote(INITIAL_GRATITUDE_WALL, '  hi ', 'Gratitude');
  assert.ok(invalid.error);
  assert.equal(invalid.posts.length, INITIAL_GRATITUDE_WALL.length);

  const valid = addGratitudeNote(
    INITIAL_GRATITUDE_WALL,
    'Taking five quiet minutes before my next meeting helped me breathe.',
    'Quiet Win',
    'Berlin',
  );
  assert.equal(valid.error, undefined);
  assert.equal(valid.posts.length, INITIAL_GRATITUDE_WALL.length + 1);
  assert.equal(valid.posts[0].region, 'Berlin');
});

test('getBreathingPhase cycles smoothly through 4-2-6 inhale, hold, and exhale', () => {
  const inhale = getBreathingPhase(0);
  assert.equal(inhale.phase, 'Inhale');
  assert.equal(inhale.secondsRemaining, 4);

  const hold = getBreathingPhase(4);
  assert.equal(hold.phase, 'Hold');
  assert.equal(hold.secondsRemaining, 2);

  const exhale = getBreathingPhase(6);
  assert.equal(exhale.phase, 'Exhale');
  assert.equal(exhale.secondsRemaining, 6);

  const wrapped = getBreathingPhase(12);
  assert.equal(wrapped.phase, 'Inhale');
});

test('filterGratitudePosts filters cleanly by note theme', () => {
  const all = filterGratitudePosts(INITIAL_GRATITUDE_WALL, 'All');
  assert.equal(all.length, INITIAL_GRATITUDE_WALL.length);

  const quietWins = filterGratitudePosts(INITIAL_GRATITUDE_WALL, 'Quiet Win');
  assert.ok(quietWins.length > 0);
  assert.ok(quietWins.every((p) => p.theme === 'Quiet Win'));
});

test('applyScheduleAction snoozes a reminder by 1 hour cleanly', () => {
  const seed: ScheduleItem[] = [
    {
      id: 's-snooze',
      title: 'Evening Unwind',
      timeSlot: 'Today · 21:30',
      cadence: 'Daily',
      category: 'Routine',
      status: 'accepted',
      source: 'ai-agent',
    },
  ];
  const snoozed = applyScheduleAction(seed, { type: 'snooze', id: 's-snooze' });
  assert.equal(snoozed[0].timeSlot, 'Today · 22:30');
  assert.equal(snoozed[0].status, 'proposed');
});

test('social feed filtering, post creation, and commenting work reliably', () => {
  const stories = filterSocialPosts(INITIAL_SOCIAL_FEED, 'Story');
  assert.ok(stories.length > 0);
  assert.ok(stories.every((p) => p.category === 'Story'));

  const invalidPost = createSocialPost(INITIAL_SOCIAL_FEED, 'hi', 'Check-In');
  assert.ok(invalidPost.error);

  const created = createSocialPost(
    INITIAL_SOCIAL_FEED,
    'Took a 10-minute silent walk between meetings.',
    'Milestone',
    'Peer',
  );
  assert.equal(created.error, undefined);
  assert.equal(created.posts.length, INITIAL_SOCIAL_FEED.length + 1);

  const withReply = addSocialComment(created.posts, created.posts[0].id, 'Proud of you!');
  assert.equal(withReply[0].comments.length, 1);
  assert.equal(withReply[0].comments[0].text, 'Proud of you!');
});

test('nextFriendStatus cycles none -> pending -> connected -> none and createAudioRoom validates', () => {
  assert.equal(nextFriendStatus('none'), 'pending');
  assert.equal(nextFriendStatus('pending'), 'connected');
  assert.equal(nextFriendStatus('connected'), 'none');

  const badRoom = createAudioRoom(INITIAL_AUDIO_ROOMS, 'ab', 'x', 'Calm & Breath');
  assert.ok(badRoom.error);

  const newRoom = createAudioRoom(
    INITIAL_AUDIO_ROOMS,
    'Midnight Quiet Breathing',
    'Gentle breath pacing before sleep',
    'Sleep',
  );
  assert.equal(newRoom.error, undefined);
  assert.equal(newRoom.rooms.length, INITIAL_AUDIO_ROOMS.length + 1);
});

test('bilingual Persian companion replies, pathway search, and breathing cycle work cleanly', () => {
  const faSleepReply = generateCompanionReply('امشب خوابم نمی‌برد', 'anxious', null, 'fa');
  assert.equal(faSleepReply.sender, 'companion');
  assert.ok(faSleepReply.text.includes('خواب') || faSleepReply.text.includes('بیدار'));
  assert.equal(faSleepReply.suggestedSchedule?.title, 'خاموشی نمایشگر و صدای اقیانوس');

  const faAnxietyPathways = filterPathways(CLINICAL_PATHWAYS, 'اضطراب', 'all');
  assert.ok(faAnxietyPathways.some((p) => p.id === 'anxiety-panic'));

  const faInhale = getBreathingPhase(0, 'fa');
  assert.equal(faInhale.phaseKey, 'Inhale');
  assert.equal(faInhale.phase, 'دم');
});

