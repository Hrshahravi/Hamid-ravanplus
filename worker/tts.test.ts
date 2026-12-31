import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { type Env } from './index.ts';

/*
 * The Worker's server voice contract: honest 503 when no provider is
 * configured, configured status and health flag, audio bytes with CORS and the
 * provider request shape, and validation. No real provider is called.
 */

const origin = 'https://hrshahravi.github.io';

function envWith(overrides: Partial<Env> = {}): Env {
  return {
    ALLOWED_ORIGIN: origin,
    ...overrides,
  } as Env;
}

function stubProvider(
  t: { after: (fn: () => void) => void },
  handler: (call: { url: string; authorization: string; body: Record<string, unknown> }) => Response | Promise<Response>,
) {
  const original = globalThis.fetch;
  const calls: { url: string; authorization: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('https://tts.example/')) {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const call = {
        url,
        authorization: headers.authorization ?? '',
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      };
      calls.push(call);
      return handler(call);
    }
    return original(input, init);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}

test('without a configured provider the voice is honestly unavailable and not an AI error', async () => {
  const status = await worker.fetch(new Request('https://worker.test/tts/status'), envWith());
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { ok: true, configured: false, provider: null, voice: null });

  const speech = await worker.fetch(
    new Request('https://worker.test/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.31' },
      body: JSON.stringify({ text: 'سلام', lang: 'fa' }),
    }),
    envWith(),
  );
  assert.equal(speech.status, 503);
  const body = (await speech.json()) as { ok?: boolean; kind?: string; problem?: string };
  assert.equal(body.ok, false);
  assert.equal(body.kind, 'not-configured');
  assert.match(body.problem ?? '', /not configured/);

  const health = await worker.fetch(new Request('https://worker.test/health'), envWith());
  const healthBody = (await health.json()) as { tts?: boolean };
  assert.equal(healthBody.tts, false);
});

test('a configured provider returns audio bytes with CORS and validates the sentence', async (t) => {
  const calls = stubProvider(t, () =>
    new Response('abcd', {
      status: 200,
      headers: { 'content-type': 'audio/mpeg' },
    }),
  );
  const env = envWith({
    TTS_PROVIDER_URL: 'https://tts.example/v1',
    TTS_PROVIDER_PATH: '/audio/speech',
    TTS_MODEL: 'persian-voice-1',
    TTS_VOICE_FA: 'fa-female',
    TTS_API_KEY: 'secret-tts-key',
  });

  const status = await worker.fetch(new Request('https://worker.test/tts/status'), env);
  assert.deepEqual(await status.json(), {
    ok: true,
    configured: true,
    provider: 'openai-compatible',
    voice: 'fa-female',
  });
  const health = await worker.fetch(new Request('https://worker.test/health'), env);
  assert.equal(((await health.json()) as { tts?: boolean }).tts, true);
  assert.equal(JSON.stringify(await (await worker.fetch(new Request('https://worker.test/health'), env)).json()).includes('secret-tts-key'), false);

  const speech = await worker.fetch(
    new Request('https://worker.test/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.32' },
      body: JSON.stringify({ text: 'سلام، حال شما چطور است؟', lang: 'fa' }),
    }),
    env,
  );
  assert.equal(speech.status, 200);
  assert.match(speech.headers.get('content-type') ?? '', /audio\/mpeg/);
  assert.equal(speech.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual([...new Uint8Array(await speech.arrayBuffer())], [97, 98, 99, 100]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://tts.example/v1/audio/speech');
  assert.equal(calls[0].authorization, 'Bearer secret-tts-key');
  assert.deepEqual(calls[0].body, {
    model: 'persian-voice-1',
    input: 'سلام، حال شما چطور است؟',
    voice: 'fa-female',
    response_format: 'mp3',
    language: 'fa',
  });

  const empty = await worker.fetch(
    new Request('https://worker.test/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.33' },
      body: JSON.stringify({ text: '   ', lang: 'fa' }),
    }),
    env,
  );
  assert.equal(empty.status, 422);
  const long = await worker.fetch(
    new Request('https://worker.test/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.34' },
      body: JSON.stringify({ text: 'x'.repeat(700), lang: 'fa' }),
    }),
    env,
  );
  assert.equal(long.status, 422);
});

test('an edge-configured deployment reports the real Persian female voice without any key', async () => {
  const env = envWith({ TTS_PROVIDER: 'edge' });
  const status = await worker.fetch(new Request('https://worker.test/tts/status'), env);
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), {
    ok: true,
    configured: true,
    provider: 'edge',
    voice: 'fa-IR-DilaraNeural',
  });
  const health = await worker.fetch(new Request('https://worker.test/health'), env);
  assert.equal(((await health.json()) as { tts?: boolean }).tts, true);
});

test('a provider error is reported as a speech failure with a clear kind', async (t) => {
  stubProvider(t, () => new Response('{}', { status: 500 }));
  const env = envWith({ TTS_PROVIDER_URL: 'https://tts.example/v1' });
  const response = await worker.fetch(
    new Request('https://worker.test/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.35' },
      body: JSON.stringify({ text: 'سلام', lang: 'fa' }),
    }),
    env,
  );
  assert.equal(response.status, 502);
  const body = (await response.json()) as { ok?: boolean; kind?: string; problem?: string };
  assert.equal(body.ok, false);
  assert.equal(body.kind, 'provider-error');
  assert.match(body.problem ?? '', /500/);
});
