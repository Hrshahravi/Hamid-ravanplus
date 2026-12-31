import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TTS_MAX_TEXT,
  readTtsConfig,
  synthesizeSpeech,
  ttsEndpoint,
  ttsRequestBody,
  ttsStatus,
} from './tts.ts';

const env = {
  TTS_PROVIDER_URL: 'https://tts.example/v1/',
  TTS_MODEL: 'persian-voice-1',
  TTS_VOICE_FA: 'fa-female',
  TTS_VOICE_EN: 'en-female',
  TTS_API_KEY: 'tts-secret-value',
};

test('the server voice stays unconfigured unless a valid https provider URL is set', () => {
  assert.equal(readTtsConfig({}), null);
  assert.equal(readTtsConfig({ TTS_PROVIDER_URL: 'http://tts.example' }), null);
  assert.equal(readTtsConfig({ TTS_PROVIDER_URL: 'javascript:alert(1)' }), null);
  const config = readTtsConfig(env)!;
  assert.equal(config.baseUrl, 'https://tts.example/v1');
  assert.equal(config.path, '/audio/speech');
  assert.equal(config.model, 'persian-voice-1');
  assert.equal(config.voiceFa, 'fa-female');
  assert.equal(config.voiceEn, 'en-female');
  assert.equal(ttsEndpoint(config), 'https://tts.example/v1/audio/speech');
  const defaults = readTtsConfig({ TTS_PROVIDER_URL: 'https://tts.example' })!;
  assert.equal(defaults.voiceFa, 'fa-IR');
  assert.equal(defaults.voiceEn, defaults.voiceFa);
  assert.equal(defaults.apiKey, '');
  assert.equal(ttsStatus(null).configured, false);
  const status = ttsStatus(config);
  assert.deepEqual(status, { ok: true, configured: true, provider: 'openai-compatible' });
  assert.equal(JSON.stringify(status).includes('tts-secret-value'), false);
  assert.equal(JSON.stringify(status).includes('tts.example'), false);
});

test('the provider request is OpenAI-compatible and keeps the key in the header only', () => {
  const config = readTtsConfig(env)!;
  const body = ttsRequestBody(config, 'سلام', 'fa');
  assert.deepEqual(body, {
    model: 'persian-voice-1',
    input: 'سلام',
    voice: 'fa-female',
    response_format: 'mp3',
    language: 'fa',
  });
  assert.equal(JSON.stringify(body).includes('tts-secret-value'), false);
  assert.equal(ttsRequestBody(config, 'hello', 'en').voice, 'en-female');
});

test('a configured provider returns audio bytes with its content type', async () => {
  const config = readTtsConfig(env)!;
  const bytes = new Uint8Array([1, 2, 3, 4]);
  let seenUrl = '';
  let seenAuth = '';
  let seenBody: Record<string, unknown> = {};
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(url);
    seenAuth = ((init?.headers ?? {}) as Record<string, string>).authorization ?? '';
    seenBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(bytes.buffer.slice(0) as ArrayBuffer, { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  }) as typeof fetch;
  const result = await synthesizeSpeech(config, 'سلام', 'fa', { fetcher });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual([...result.audio], [1, 2, 3, 4]);
    assert.equal(result.contentType, 'audio/mpeg');
  }
  assert.equal(seenUrl, 'https://tts.example/v1/audio/speech');
  assert.equal(seenAuth, 'Bearer tts-secret-value');
  assert.equal(seenBody.input, 'سلام');
  assert.equal(seenBody.voice, 'fa-female');
});

test('a JSON base64 audio reply is accepted, and provider failures are typed honestly', async () => {
  const config = readTtsConfig(env)!;
  const base64 = btoa(String.fromCharCode(9, 8, 7));
  const jsonAudio = await synthesizeSpeech(config, 'سلام', 'fa', {
    fetcher: (async () =>
      new Response(JSON.stringify({ audio_base64: base64, content_type: 'audio/wav' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch,
  });
  assert.equal(jsonAudio.ok, true);
  if (jsonAudio.ok) {
    assert.deepEqual([...jsonAudio.audio], [9, 8, 7]);
    assert.equal(jsonAudio.contentType, 'audio/wav');
  }

  const notConfigured = await synthesizeSpeech(null, 'سلام', 'fa');
  assert.equal(notConfigured.ok, false);
  if (!notConfigured.ok) assert.equal(notConfigured.kind, 'not-configured');

  const tooLong = await synthesizeSpeech(config, 'x'.repeat(TTS_MAX_TEXT + 1), 'fa');
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.status, 422);
  const empty = await synthesizeSpeech(config, '   ', 'fa');
  assert.equal(empty.ok, false);

  const serverError = await synthesizeSpeech(config, 'سلام', 'fa', {
    fetcher: (async () => new Response('{}', { status: 503 })) as typeof fetch,
  });
  assert.equal(serverError.ok, false);
  if (!serverError.ok) {
    assert.equal(serverError.kind, 'provider-error');
    assert.equal(serverError.status, 503);
    assert.match(serverError.problem, /503/);
  }

  const network = await synthesizeSpeech(config, 'سلام', 'fa', {
    fetcher: (async () => {
      throw new TypeError('offline');
    }) as typeof fetch,
  });
  assert.equal(network.ok, false);
  if (!network.ok) assert.match(network.problem, /could not be reached/);

  const pointless = await synthesizeSpeech(config, 'سلام', 'fa', {
    fetcher: (async () =>
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch,
  });
  assert.equal(pointless.ok, false);
  if (!pointless.ok) assert.equal(pointless.kind, 'empty');
});

test('a slow or cancelled provider request fails without hanging forever', async () => {
  const config = readTtsConfig(env)!;
  const slow = await synthesizeSpeech(config, 'سلام', 'fa', {
    timeoutMs: 10,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.equal(slow.ok, false);
  if (!slow.ok) assert.equal(slow.kind, 'timeout');

  const controller = new AbortController();
  const cancelled = synthesizeSpeech(config, 'سلام', 'fa', {
    signal: controller.signal,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  controller.abort();
  const result = await cancelled;
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.kind, 'cancelled');
});
