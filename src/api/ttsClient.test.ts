import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchTtsStatus, synthesizeServerSpeech, ttsUrlFor } from './ttsClient.ts';

const apiUrl = 'https://worker.example/chat';

test('the TTS paths live on the same Worker origin as chat and only for https', async () => {
  assert.equal(ttsUrlFor('/tts', apiUrl), 'https://worker.example/tts');
  assert.equal(ttsUrlFor('/tts/status', apiUrl), 'https://worker.example/tts/status');
  assert.equal(ttsUrlFor('/tts', 'local'), null);
  assert.equal(ttsUrlFor('/tts', 'http://worker.example/chat'), null);
  assert.equal(ttsUrlFor('/tts/status', ''), null);

  const status = await fetchTtsStatus({
    apiUrl,
    fetcher: (async () =>
      new Response(JSON.stringify({ ok: true, configured: true, provider: 'openai-compatible' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch,
  });
  assert.deepEqual(status, { configured: true, provider: 'openai-compatible' });

  const notConfigured = await fetchTtsStatus({
    apiUrl,
    fetcher: (async () =>
      new Response(JSON.stringify({ ok: true, configured: false, provider: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch,
  });
  assert.equal(notConfigured.configured, false);
  assert.equal((await fetchTtsStatus({ apiUrl, fetcher: (async () => new Response('', { status: 404 })) as typeof fetch })).configured, false);
  const offline = await fetchTtsStatus({
    apiUrl,
    fetcher: (async () => {
      throw new TypeError('offline');
    }) as typeof fetch,
  });
  assert.equal(offline.configured, false);
});

test('server speech returns audio bytes and never throws on failures', async () => {
  let seenUrl = '';
  let seenBody: unknown = null;
  const ok = await synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
    fetcher: (async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url);
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response('ab', {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    }) as typeof fetch,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.contentType, 'audio/mpeg');
    assert.equal(ok.audio.size, 2);
  }
  assert.equal(seenUrl, 'https://worker.example/tts');
  assert.deepEqual(seenBody, { text: 'سلام', lang: 'fa' });

  const notConfigured = await synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
    fetcher: (async () =>
      new Response(JSON.stringify({ ok: false, kind: 'not-configured', problem: 'not configured' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch,
  });
  assert.equal(notConfigured.ok, false);
  if (!notConfigured.ok) assert.equal(notConfigured.kind, 'not-configured');

  const failed = await synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
    fetcher: (async () => new Response('{}', { status: 502 })) as typeof fetch,
  });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.kind, 'failed');

  const empty = await synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
    fetcher: (async () => new Response('', { status: 200, headers: { 'content-type': 'audio/mpeg' } })) as typeof fetch,
  });
  assert.equal(empty.ok, false);

  const offline = await synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
    fetcher: (async () => {
      throw new TypeError('offline');
    }) as typeof fetch,
  });
  assert.equal(offline.ok, false);
  if (!offline.ok) assert.equal(offline.kind, 'failed');

  const controller = new AbortController();
  const cancelled = synthesizeServerSpeech('سلام', 'fa', {
    apiUrl,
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

  const local = await synthesizeServerSpeech('سلام', 'fa', { apiUrl: 'local' });
  assert.equal(local.ok, false);
  if (!local.ok) assert.equal(local.kind, 'not-configured');
});
