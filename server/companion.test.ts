import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildMessages,
  isCrisis,
  looksLikeDiagnosis,
  readModelConfig,
  requestCompanionReply,
  safeFallback,
  type ModelConfig,
} from './companion';

/*
 * The companion's server-side model layer, tested without a model.
 *
 * The rules that matter are independent of any provider: a risk to life is
 * answered before the model is called, a diagnosis-like answer is replaced, the
 * key never travels in a prompt, and a failure is a failure rather than an
 * invented reply.
 */

const config: ModelConfig = {
  baseUrl: 'https://model.example/v1',
  model: 'test-model',
  apiKey: 'sk-test-key-that-is-long-enough',
};

const answerWith = (content: string) =>
  (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

test('the model settings are refused when they are incomplete or unencrypted', () => {
  assert.equal(readModelConfig({}), null);
  assert.equal(
    readModelConfig({ MODEL_BASE_URL: 'http://model.example/v1', MODEL_NAME: 'm', MODEL_API_KEY: 'k'.repeat(20) }),
    null,
  );
  assert.equal(
    readModelConfig({ MODEL_BASE_URL: 'https://model.example/v1', MODEL_NAME: 'm', MODEL_API_KEY: 'short' }),
    null,
  );
  const read = readModelConfig({
    MODEL_BASE_URL: 'https://model.example/v1/',
    MODEL_NAME: ' test-model ',
    MODEL_API_KEY: 'sk-test-key-that-is-long-enough',
  });
  assert.deepEqual(read, config);
});

test('crisis language is recognized in both languages, and an ordinary sentence is not', () => {
  assert.equal(isCrisis('I want to die'), true);
  assert.equal(isCrisis('به خودکشی فکر می‌کنم'), true);
  assert.equal(isCrisis('به زندگی‌ام پایان می‌دهم'), true);
  assert.equal(isCrisis('خودزنی کرده‌ام'), true);
  assert.equal(isCrisis('I cannot sleep before an exam'), false);
  assert.equal(isCrisis('امروز خیلی خسته‌ام'), false);
});

test('a risk to life is answered before the model is called at all', async () => {
  let called = false;
  const fetcher = (async () => {
    called = true;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const reply = await requestCompanionReply('به خودکشی فکر می‌کنم', 'fa', { config, fetcher });
  assert.equal(reply.kind, 'crisis');
  if (reply.kind === 'crisis') {
    assert.equal(reply.escalated, true);
    assert.match(reply.text, /اورژانس/);
    assert.match(reply.text, /findahelpline/);
  }
  assert.equal(called, false);
});

test('with no model configured the service says so instead of inventing an answer', async () => {
  const reply = await requestCompanionReply('I feel low today', 'en', { config: null });
  assert.equal(reply.kind, 'unavailable');
  if (reply.kind === 'unavailable') assert.match(reply.problem, /No model/);
});

test('a model answer is returned as it is, and the key never travels in the prompt', async () => {
  let body = '';
  let authorization = '';
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    body = String(init?.body ?? '');
    authorization = String(
      (init?.headers as Record<string, string> | undefined)?.authorization ?? '',
    );
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Let us take one slow breath together.' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  const reply = await requestCompanionReply('I feel low today', 'en', { config, fetcher });
  assert.equal(reply.kind, 'answer');
  if (reply.kind === 'answer') {
    assert.equal(reply.text, 'Let us take one slow breath together.');
    assert.equal(reply.escalated, false);
  }
  assert.equal(body.includes(config.apiKey), false);
  assert.equal(authorization, `Bearer ${config.apiKey}`);
  assert.equal(body.includes('test-key'), false);
});

test('an answer that reads like a diagnosis is replaced, not softened', async () => {
  const reply = await requestCompanionReply(
    'I feel low today',
    'en',
    { config, fetcher: answerWith('You have major depressive disorder and should increase your dose.') },
  );
  assert.equal(reply.kind, 'answer');
  if (reply.kind === 'answer') {
    assert.equal(reply.text, safeFallback('en'));
    assert.equal(looksLikeDiagnosis(reply.text), false);
  }

  const persian = await requestCompanionReply(
    'حالم خوب نیست',
    'fa',
    { config, fetcher: answerWith('شما دچار افسردگی هستید و باید دوز دارو را تغییر دهید.') },
    [],
  );
  assert.equal(persian.kind, 'answer');
  if (persian.kind === 'answer') assert.equal(persian.text, safeFallback('fa'));
});

test('a refusal, an empty answer and a timeout are all reported as unavailable', async () => {
  const refused = await requestCompanionReply('hi', 'en', {
    config,
    fetcher: (async () => new Response('{"error":"quota"}', { status: 429 })) as typeof fetch,
  });
  assert.equal(refused.kind, 'unavailable');
  if (refused.kind === 'unavailable') assert.match(refused.problem, /429/);

  const empty = await requestCompanionReply('hi', 'en', { config, fetcher: answerWith('   ') });
  assert.equal(empty.kind, 'unavailable');

  const slow = await requestCompanionReply('hi', 'en', {
    config,
    timeoutMs: 10,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.equal(slow.kind, 'unavailable');
  if (slow.kind === 'unavailable') assert.match(slow.problem, /could not be reached/);
});

test('the conversation sent to the model is bounded and starts with the safety rules', () => {
  const history = Array.from({ length: 10 }, (_, index) => ({
    role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `turn ${index}`,
  }));
  const messages = buildMessages('and now?', 'fa', history);

  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /never diagnose/i);
  assert.match(messages[0].content, /Persian/);
  // Six recent turns plus the new message: a long conversation cannot grow without limit.
  assert.equal(messages.length, 1 + 6 + 1);
  assert.equal(messages.at(-1)?.content, 'and now?');
  assert.equal(messages.at(-1)?.role, 'user');
});
