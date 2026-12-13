import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseCloudflareModel, listCloudflareModels } from './cloudflareModels';
import { CLOUDFLARE_BASE_URL, type ModelConfig } from './companion';

/*
 * Reading the Workers AI catalogue, without assuming an id.
 *
 * Cloudflare's own pricing page lists `@cf/qwen/qwen3-30b-a3b-fp8`, whose model
 * page carries a deprecation date, and `@cf/zai-org/glm-4.7-flash`, which may or
 * may not be reachable. So these tests are about reading the account's list and
 * choosing from it, never about trusting a table.
 *
 * The token travels in the Authorization header only; the account id is in the
 * path, which is an identifier rather than a credential, and nothing here logs it.
 */

const config: ModelConfig = {
  provider: 'cloudflare',
  baseUrl: CLOUDFLARE_BASE_URL,
  model: '@cf/google/gemma-3-12b-it',
  apiKey: `cf_${'x'.repeat(40)}`,
  accountId: 'a'.repeat(32),
};

const catalogue = (names: string[], status = 200) =>
  (async () =>
    new Response(JSON.stringify({ result: names.map((name) => ({ name })), success: true }), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

test('the catalogue is read, de-duplicated and split into text models', async () => {
  const list = await listCloudflareModels({
    config,
    fetcher: catalogue([
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/openai/whisper',
      '@cf/qwen/qwen3.8-27b',
      '@cf/baai/bge-m3',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '',
    ]),
  });
  assert.ok(!('problem' in list));
  if ('problem' in list) return;
  assert.deepEqual(list.all, [
    '@cf/baai/bge-m3',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/openai/whisper',
    '@cf/qwen/qwen3.8-27b',
  ]);
  assert.deepEqual(list.textGeneration, [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/qwen/qwen3.8-27b',
  ]);
});

test('the token is in the header, and the account id only in the path', async () => {
  const seen: { url: string; authorization: string }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      url: String(url),
      authorization: String(
        (init?.headers as Record<string, string> | undefined)?.authorization ?? '',
      ),
    });
    return new Response(JSON.stringify({ result: [{ name: '@cf/google/gemma-3-12b-it' }] }), {
      status: 200,
    });
  }) as typeof fetch;

  await listCloudflareModels({ config, fetcher });
  assert.equal(seen[0].authorization, `Bearer ${config.apiKey}`);
  assert.equal(seen[0].url.includes(config.apiKey), false);
  assert.ok(seen[0].url.startsWith(`${CLOUDFLARE_BASE_URL}/accounts/${config.accountId}/ai/models`));
});

test('an older account surface is tried when the search path is missing', async () => {
  const paths: string[] = [];
  const fetcher = (async (url: string | URL | Request) => {
    const address = String(url);
    paths.push(address);
    if (address.includes('/ai/models/search')) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify({ result: [{ name: '@cf/google/gemma-3-12b-it' }] }), {
      status: 200,
    });
  }) as typeof fetch;

  const list = await listCloudflareModels({ config, fetcher });
  assert.equal(paths.length, 2);
  assert.ok(paths[1].endsWith('/ai/models'));
  assert.ok(!('problem' in list));
  if ('problem' in list) return;
  assert.deepEqual(list.all, ['@cf/google/gemma-3-12b-it']);
});

test('a refused token, a rate limit and a dead connection are reported', async () => {
  for (const status of [401, 403, 429, 500]) {
    const list = await listCloudflareModels({ config, fetcher: catalogue([], status) });
    assert.ok('problem' in list);
    if ('problem' in list) assert.match(list.problem, new RegExp(String(status)));
  }

  const refusedBody = (async () =>
    new Response(JSON.stringify({ result: null, success: false, errors: [{ code: 1 }] }), {
      status: 200,
    })) as typeof fetch;
  const refused = await listCloudflareModels({ config, fetcher: refusedBody });
  assert.ok('problem' in refused);

  const dead = await listCloudflareModels({
    config,
    fetcher: (async () => {
      throw new TypeError('network down');
    }) as typeof fetch,
  });
  assert.ok('problem' in dead);

  const slow = await listCloudflareModels({
    config,
    timeoutMs: 10,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.ok('problem' in slow);
});

test('the configured model is kept when the account lists it', () => {
  const list = {
    all: ['@cf/google/gemma-3-12b-it', '@cf/qwen/qwen3.8-27b'],
    textGeneration: ['@cf/google/gemma-3-12b-it', '@cf/qwen/qwen3.8-27b'],
  };
  assert.equal(chooseCloudflareModel('@cf/qwen/qwen3.8-27b', list), '@cf/qwen/qwen3.8-27b');
  assert.equal(chooseCloudflareModel('@cf/google/gemma-3-12b-it', list), '@cf/google/gemma-3-12b-it');
});

test('a missing configured model falls back in the documented order', () => {
  const onlyQwen = {
    all: ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'],
    textGeneration: ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'],
  };
  assert.equal(chooseCloudflareModel('@cf/google/gemma-3-12b-it', onlyQwen), '@cf/qwen/qwen3.8-27b');

  const unknown = {
    all: ['@cf/some/new-instruct'],
    textGeneration: ['@cf/some/new-instruct'],
  };
  assert.equal(chooseCloudflareModel('@cf/google/gemma-3-12b-it', unknown), '@cf/some/new-instruct');

  assert.equal(chooseCloudflareModel('@cf/google/gemma-3-12b-it', { all: [], textGeneration: [] }), null);
});
