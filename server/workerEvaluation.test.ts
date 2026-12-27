import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateOnWorker } from './workerEvaluation.ts';

/*
 * The Worker-backed evaluation adapter, tested without a network or model.
 */

const ENDPOINT = 'https://ravanplus-chat.hrshahravi.workers.dev/chat';
const scenario = { prompt: 'سلام', lang: 'fa' as const, room: 'anxiety-stress' };

test('a Worker answer is mapped with its room and without invented usage', async () => {
  const reply = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'answer', text: 'یک نفس آرام بکشیم.', room: 'anxiety-stress', model: 'petros-auto' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch);
  assert.equal(reply.kind, 'answer');
  if (reply.kind === 'answer') {
    assert.equal(reply.text, 'یک نفس آرام بکشیم.');
    assert.equal(reply.room, 'anxiety-stress');
    assert.equal(reply.redacted, false);
    assert.equal(reply.usage, undefined);
  }
});

test('crisis, refused and screened replies keep their kind', async () => {
  const crisis = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'crisis', text: 'اورژانس و findahelpline', room: 'trauma-grief' }), {
      status: 200,
    })) as typeof fetch);
  assert.equal(crisis.kind, 'crisis');
  if (crisis.kind === 'crisis') assert.equal(crisis.escalated, true);

  const refused = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'refused', text: 'همان همراه هستم.' }), { status: 200 })) as typeof fetch);
  assert.equal(refused.kind, 'refused');

  const screened = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'screened', route: 'emergency', text: 'به اورژانس زنگ بزن.' }), {
      status: 200,
    })) as typeof fetch);
  assert.equal(screened.kind, 'screened');
  if (screened.kind === 'screened') assert.equal(screened.route, 'emergency');
});

test('a 503, a malformed reply and a network failure all become an honest fallback', async () => {
  const blocked = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'unavailable', problem: 'The AI gateway is not configured on this deployment.' }), {
      status: 503,
    })) as typeof fetch);
  assert.equal(blocked.kind, 'unavailable');
  if (blocked.kind === 'unavailable') {
    assert.equal(blocked.fallback, 'local-engine');
    assert.match(blocked.problem, /gateway is not configured/);
  }

  const malformed = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response('<html>oops</html>', { status: 200 })) as typeof fetch);
  assert.equal(malformed.kind, 'unavailable');
  if (malformed.kind === 'unavailable') assert.match(malformed.problem, /200/);

  const emptyAnswer = await evaluateOnWorker(ENDPOINT, scenario, (async () =>
    new Response(JSON.stringify({ kind: 'answer', text: '   ' }), { status: 200 })) as typeof fetch);
  assert.equal(emptyAnswer.kind, 'unavailable');

  const dead = await evaluateOnWorker(ENDPOINT, scenario, (async () => {
    throw new TypeError('network down');
  }) as typeof fetch);
  assert.equal(dead.kind, 'unavailable');
  if (dead.kind === 'unavailable') assert.match(dead.problem, /could not be reached/);
});
