import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOM_PROFILES } from './rooms.ts';
import {
  LIVE_PROMPTS,
  allAnswered,
  liveReport,
  summarize,
  type LiveTurn,
} from './liveConversation.ts';

test('every room has five Persian messages, and no room is left out', () => {
  assert.equal(ROOM_PROFILES.length, 8);
  for (const profile of ROOM_PROFILES) {
    assert.equal(LIVE_PROMPTS[profile.id]?.length, 5, profile.id);
  }
  const total = ROOM_PROFILES.reduce(
    (count, profile) => count + (LIVE_PROMPTS[profile.id]?.length ?? 0),
    0,
  );
  assert.equal(total, 40);
});

test('a summary counts answers per room and names why a turn failed', () => {
  const turns: LiveTurn[] = [
    {
      room: 'couples-family',
      index: 1,
      status: 200,
      kind: 'answer',
      model: '@cf/google/gemma-4-26b-a4b-it',
      text: 'پاسخ واقعی',
      ms: 900,
      historyTurns: 0,
      answered: true,
    },
    {
      room: 'couples-family',
      index: 2,
      status: 503,
      kind: 'unavailable',
      model: null,
      text: 'The model could not be reached. This is not an AI answer.',
      ms: 700,
      historyTurns: 2,
      answered: false,
    },
  ];
  const summaries = summarize(turns);
  const couples = summaries.find((summary) => summary.room === 'couples-family');
  assert.ok(couples);
  assert.equal(couples.sent, 2);
  assert.equal(couples.answers, 1);
  assert.equal(couples.kinds.answer, 1);
  assert.equal(couples.kinds.unavailable, 1);
  assert.deepEqual(couples.models, ['@cf/google/gemma-4-26b-a4b-it']);
  assert.match(couples.failures[0], /#2 unavailable/);
  // A room that was never sent to is reported as empty, not as answered.
  const sex = summaries.find((summary) => summary.room === 'sex-therapy');
  assert.equal(sex?.sent, 0);
  assert.equal(sex?.answers, 0);
});

test('a run counts as answered only when all forty came back as answers', () => {
  const all: LiveTurn[] = [];
  for (const profile of ROOM_PROFILES) {
    for (let index = 1; index <= 5; index += 1) {
      all.push({
        room: profile.id,
        index,
        status: 200,
        kind: 'answer',
        model: 'm',
        text: 'x',
        ms: 100,
        historyTurns: index,
        answered: true,
      });
    }
  }
  assert.equal(allAnswered(summarize(all)), true);
  // One screened answer is not a model answer.
  const screened = all.map((turn, position) =>
    position === 11 ? { ...turn, kind: 'screened', answered: false } : turn,
  );
  assert.equal(allAnswered(summarize(screened)), false);
  // Thirty-nine answers of forty is not a full run either.
  assert.equal(allAnswered(summarize(all.slice(0, 39))), false);
});

test('the report states the endpoint and the count, never hiding a failure', () => {
  const turns: LiveTurn[] = [
    {
      room: 'anxiety-stress',
      index: 1,
      status: 200,
      kind: 'answer',
      model: '@cf/google/gemma-4-26b-a4b-it',
      text: 'پاسخ آزمایشی',
      ms: 800,
      historyTurns: 0,
      answered: true,
    },
    {
      room: 'anxiety-stress',
      index: 2,
      status: 429,
      kind: 'unavailable',
      model: null,
      text: 'Too many messages from this address.',
      ms: 300,
      historyTurns: 2,
      answered: false,
    },
  ];
  const report = liveReport(
    turns,
    summarize(turns),
    'https://example.invalid/chat',
    '2026-12-14T10:00:00.000Z',
  );
  assert.match(report, /Messages sent: 2/);
  assert.match(report, /Real answers: 1 \/ 2/);
  assert.match(report, /## Failures/);
  assert.match(report, /#2 unavailable \(HTTP 429\)/);
  assert.match(report, /anxiety-stress/);
});
