import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GEMINI_BASE_URL, type ModelConfig } from './companion';
import { chooseGeminiModel, listGeminiModels } from './geminiModels';

/*
 * Reading the models a key can actually reach.
 *
 * The default model is `gemini-2.5-flash`; if the account cannot reach it, the
 * account's own list decides, not a guess. The key travels only in the
 * Authorization header and never appears in a URL or a result.
 */

const config: ModelConfig = {
  provider: 'gemini',
  baseUrl: GEMINI_BASE_URL,
  model: 'gemini-2.5-flash',
  apiKey: `AIza${'x'.repeat(35)}`,
};

const listing = (ids: string[], status = 200) =>
  (async () =>
    new Response(JSON.stringify({ data: ids.map((id) => ({ id })) }), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

test('the model list is read, cleaned and filtered to Flash', async () => {
  const list = await listGeminiModels({
    config,
    fetcher: listing([
      'models/gemini-2.5-flash',
      'models/gemini-2.5-pro',
      'gemini-2.5-flash-lite',
      'models/gemini-embedding-001',
      '',
    ]),
  });
  assert.ok(!('problem' in list));
  if ('problem' in list) return;
  assert.deepEqual(list.all, [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.5-pro',
    'gemini-embedding-001',
  ]);
  assert.deepEqual(list.flash, ['gemini-2.5-flash', 'gemini-2.5-flash-lite']);
});

test('the key travels in the header, never in the address', async () => {
  let url = '';
  let authorization = '';
  const fetcher = (async (address: string | URL | Request, init?: RequestInit) => {
    url = String(address);
    authorization = String(
      (init?.headers as Record<string, string> | undefined)?.authorization ?? '',
    );
    return new Response(JSON.stringify({ data: [{ id: 'models/gemini-2.5-flash' }] }), {
      status: 200,
    });
  }) as typeof fetch;

  await listGeminiModels({ config, fetcher });
  assert.equal(url, `${GEMINI_BASE_URL}/models`);
  assert.equal(url.includes(config.apiKey), false);
  assert.equal(url.includes('key='), false);
  assert.equal(authorization, `Bearer ${config.apiKey}`);
});

test('a rejected key, a rate limit and a dead connection are reported, not hidden', async () => {
  for (const status of [401, 403, 429, 500]) {
    const list = await listGeminiModels({ config, fetcher: listing([], status) });
    assert.ok('problem' in list);
    if ('problem' in list) assert.match(list.problem, new RegExp(String(status)));
  }

  const dead = await listGeminiModels({
    config,
    fetcher: (async () => {
      throw new TypeError('network down');
    }) as typeof fetch,
  });
  assert.ok('problem' in dead);
  if ('problem' in dead) assert.match(dead.problem, /could not be reached/);

  const slow = await listGeminiModels({
    config,
    timeoutMs: 10,
    fetcher: ((_address: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.ok('problem' in slow);
});

test('the configured model is kept when the account lists it', () => {
  const list = { all: ['gemini-2.5-pro', 'gemini-2.5-flash'], flash: ['gemini-2.5-flash'] };
  assert.equal(chooseGeminiModel('gemini-2.5-flash', list), 'gemini-2.5-flash');
});

test('an unreachable configured model falls back to a stable Flash model', () => {
  const list = {
    all: ['gemini-2.0-flash', 'gemini-2.5-flash-preview-09-2026', 'gemini-2.0-flash-lite'],
    flash: ['gemini-2.0-flash', 'gemini-2.5-flash-preview-09-2026', 'gemini-2.0-flash-lite'],
  };
  assert.equal(chooseGeminiModel('gemini-2.5-flash', list), 'gemini-2.0-flash');

  const preview = {
    all: ['gemini-2.5-flash-preview-09-2026'],
    flash: ['gemini-2.5-flash-preview-09-2026'],
  };
  assert.equal(chooseGeminiModel('gemini-2.5-flash', preview), 'gemini-2.5-flash-preview-09-2026');

  assert.equal(chooseGeminiModel('gemini-2.5-flash', { all: [], flash: [] }), null);
});
