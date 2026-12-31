import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveChatEndpoint, sendChatMessage } from './chatClient';

/*
 * The browser's way to the model.
 *
 * The production defect this file guards against: the deployed site was built
 * with an origin-only Worker address, so every real message was posted to `/`
 * and the Worker answered 404 «No such endpoint.». Every mocked browser test
 * still passed because its stub answered the fake address. These tests cover
 * the configured address and every status the Worker can return.
 */

const ENDPOINT = 'https://chat.invalid.test/chat';

test('an origin-only Worker address becomes its /chat endpoint', () => {
  assert.equal(
    resolveChatEndpoint('https://ravanplus-chat.hrshahravi.workers.dev'),
    'https://ravanplus-chat.hrshahravi.workers.dev/chat',
  );
  assert.equal(
    resolveChatEndpoint('https://ravanplus-chat.hrshahravi.workers.dev/'),
    'https://ravanplus-chat.hrshahravi.workers.dev/chat',
  );
  assert.equal(
    resolveChatEndpoint('  https://ravanplus-chat.hrshahravi.workers.dev/chat  '),
    'https://ravanplus-chat.hrshahravi.workers.dev/chat',
  );
  // Anything that is not an https address is left for the live check to refuse.
  assert.equal(resolveChatEndpoint(''), '');
  assert.equal(resolveChatEndpoint('http://localhost:8787'), 'http://localhost:8787');
});

const stub = (
  status: number,
  body: unknown,
  seen: { url?: string; body?: unknown } = {},
  raw = false,
): typeof fetch =>
  (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.url = String(input);
    seen.body = init?.body ? JSON.parse(String(init.body)) : null;
    return new Response(raw ? String(body) : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

test('a real answer is returned with its room, and the request carries the turn', async () => {
  const seen: { url?: string; body?: unknown } = {};
  const outcome = await sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    room: 'trauma-grief',
    history: [{ role: 'user', content: 'پیش از این' }],
    endpoint: ENDPOINT,
    fetcher: stub(
      200,
      { kind: 'answer', text: 'پاسخ واقعی', room: 'trauma-grief' },
      seen,
    ),
  });
  assert.deepEqual(outcome, {
    kind: 'answer',
    text: 'پاسخ واقعی',
    room: 'trauma-grief',
  });
  assert.equal(seen.url, ENDPOINT);
  const sent = seen.body as {
    message: string;
    lang: string;
    room: string | null;
    history: unknown[];
  };
  assert.equal(sent.message, 'سلام');
  assert.equal(sent.lang, 'fa');
  assert.equal(sent.room, 'trauma-grief');
  assert.equal(sent.history.length, 1);
});

test('an origin-only endpoint given to one call still posts to /chat', async () => {
  const seen: { url?: string } = {};
  await sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    endpoint: 'https://chat.invalid.test',
    fetcher: stub(200, { kind: 'answer', text: 'پاسخ', room: null }, seen),
  });
  assert.equal(seen.url, ENDPOINT);
});

test('a 404 from a wrong address is an error without a retry', async () => {
  const outcome = await sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(404, { kind: 'unavailable', problem: 'No such endpoint.' }),
  });
  assert.equal(outcome.kind, 'error');
  if (outcome.kind === 'error') {
    assert.equal(outcome.retryable, false);
    assert.match(outcome.problem, /پاسخ نامعتبر/);
  }
});

test('422 and 413 say the message was too long or had only identifying detail, no retry', async () => {
  for (const status of [422, 413]) {
    const outcome = await sendChatMessage({
      message: 'یک پیام',
      lang: 'fa',
      endpoint: ENDPOINT,
      fetcher: stub(status, { kind: 'unavailable' }),
    });
    assert.equal(outcome.kind, 'error');
    if (outcome.kind === 'error') {
      assert.equal(outcome.retryable, false);
      assert.match(outcome.problem, /بیش از حد بلند/);
      assert.match(outcome.problem, /شناسایی/);
    }
  }
});

test('429, 503 and a network failure are retryable errors', async () => {
  const limited = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(429, { kind: 'unavailable' }),
  });
  assert.equal(limited.kind, 'error');
  if (limited.kind === 'error') {
    assert.equal(limited.retryable, true);
    assert.match(limited.problem, /زیاد بود/);
  }

  const unavailable = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(503, { kind: 'unavailable' }),
  });
  assert.equal(unavailable.kind, 'error');
  if (unavailable.kind === 'error') {
    assert.equal(unavailable.retryable, true);
    assert.match(unavailable.problem, /در دسترس نیست/);
  }

  const offline = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch,
  });
  assert.equal(offline.kind, 'error');
  if (offline.kind === 'error') {
    assert.equal(offline.retryable, true);
    assert.match(offline.problem, /ارتباط/);
  }
});

test('a fixed crisis answer is returned as a crisis, never as a model answer', async () => {
  const outcome = await sendChatMessage({
    message: 'به خودکشی فکر می‌کنم',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(200, { kind: 'crisis', text: 'پاسخ ایمنی کلینیک', room: null }),
  });
  assert.deepEqual(outcome, { kind: 'crisis', text: 'پاسخ ایمنی کلینیک' });
});

test('an unreadable, empty or unknown body is an error, never invented text', async () => {
  const unreadable = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(200, 'not json', {}, true),
  });
  assert.equal(unreadable.kind, 'error');

  const empty = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(200, { kind: 'answer', text: '   ', room: null }),
  });
  assert.equal(empty.kind, 'error');

  const unknown = await sendChatMessage({
    message: 'یک پیام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(200, { kind: 'unavailable', problem: 'x' }),
  });
  assert.equal(unknown.kind, 'error');
});

test('no chat endpoint is configured in a test anyway: the local engine is named', async () => {
  const outcome = await sendChatMessage({ message: 'سلام', lang: 'fa' });
  // Without a build or runtime address there is no live call and no fake answer.
  assert.equal(outcome.kind, 'local');
});

test('streaming SSE deltas are delivered and the final answer keeps its source metadata', async () => {
  const seen: { body?: Record<string, unknown> } = {};
  const deltas: string[] = [];
  const replaced: string[] = [];
  const events = [
    { type: 'delta', text: 'سلام، ' },
    { type: 'delta', text: 'امروز حالت چطور است؟' },
    { type: 'replace', kind: 'answer', text: 'سلام. امروز حالت چطور است؟' },
    { type: 'done', kind: 'answer', text: 'سلام. امروز حالت چطور است؟', room: 'anxiety-stress', conversationId: 'conv_1' },
  ];
  const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seen.body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        for (const event of events) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    });
  }) as typeof fetch;

  const outcome = await sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    room: 'anxiety-stress',
    surface: 'academy',
    mode: 'learning',
    endpoint: ENDPOINT,
    fetcher,
    onDelta: (delta) => deltas.push(delta),
    onReplace: (text) => replaced.push(text),
  });
  assert.deepEqual(deltas, ['سلام، ', 'امروز حالت چطور است؟']);
  assert.deepEqual(replaced, ['سلام. امروز حالت چطور است؟']);
  assert.deepEqual(outcome, {
    kind: 'answer',
    text: 'سلام. امروز حالت چطور است؟',
    room: 'anxiety-stress',
    conversationId: 'conv_1',
  });
  assert.equal(seen.body?.stream, true);
  assert.equal(seen.body?.surface, 'academy');
  assert.equal(seen.body?.mode, 'learning');
});

test('a streamed safety message and an SSE error are never turned into a model answer', async () => {
  const safetyFetch = (async () =>
    new Response(
      `data: ${JSON.stringify({ type: 'message', kind: 'crisis', text: 'پاسخ ایمنی' })}\n\ndata: [DONE]\n\n`,
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    )) as typeof fetch;
  const crisis = await sendChatMessage({
    message: 'به خودکشی فکر می‌کنم',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: safetyFetch,
  });
  assert.deepEqual(crisis, { kind: 'crisis', text: 'پاسخ ایمنی' });

  const errorFetch = (async () =>
    new Response(
      `data: ${JSON.stringify({ type: 'error', kind: 'unavailable', problem: 'model down' })}\n\ndata: [DONE]\n\n`,
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    )) as typeof fetch;
  const thrown = await sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: errorFetch,
  });
  assert.equal(thrown.kind, 'error');
  if (thrown.kind === 'error') assert.equal(thrown.retryable, true);
});

test('the identity answer is passed through as a fixed clinic answer', async () => {
  const outcome = await sendChatMessage({
    message: 'تو کی هستی؟',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher: stub(200, { kind: 'identity', text: 'من نور هستم.', room: null }),
  });
  assert.deepEqual(outcome, { kind: 'identity', text: 'من نور هستم.', room: null });
});

test('an aborted request returns cancelled, not a fake answer', async () => {
  const controller = new AbortController();
  const fetcher = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }) as Promise<Response>) as typeof fetch;
  const pending = sendChatMessage({
    message: 'سلام',
    lang: 'fa',
    endpoint: ENDPOINT,
    fetcher,
    signal: controller.signal,
  });
  controller.abort();
  const outcome = await pending;
  assert.deepEqual(outcome, { kind: 'cancelled' });
});
