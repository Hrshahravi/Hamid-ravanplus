import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AI_GATEWAY_BASE_URL,
  AI_GATEWAY_DEFAULT_MODEL,
  chatCompletion,
  deltaFromResponse,
  gatewayEndpoint,
  gatewayRequestBody,
  readGatewayConfig,
  responseShape,
  streamChatCompletion,
  textFromResponse,
  usageFromResponse,
  type Message,
  type ModelConfig,
} from './aiGateway.ts';

/*
 * The Central AI Gateway is the one AI connection this project has:
 *
 *   https://aigameria.com/v1/chat/completions, default model petros-auto
 *
 * These tests run without a key or the network: they prove the endpoint, the
 * Authorization header, the configurable model, Persian text, streaming,
 * timeouts, bounded retries and that the key never appears in a body, a problem
 * or an answer.
 */

const KEY = 'test-gateway-key-that-is-long-enough';

const gateway = (overrides: Partial<ModelConfig> = {}): ModelConfig => ({
  provider: 'aigameria',
  baseUrl: AI_GATEWAY_BASE_URL,
  model: AI_GATEWAY_DEFAULT_MODEL,
  apiKey: KEY,
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const answerWith = (content: string) => (async () =>
  jsonResponse({ choices: [{ message: { role: 'assistant', content } }] })) as typeof fetch;

test('the gateway config is backend-only and defaults to petros-auto through aigameria', () => {
  assert.equal(AI_GATEWAY_BASE_URL, 'https://aigameria.com/v1');
  assert.equal(AI_GATEWAY_DEFAULT_MODEL, 'petros-auto');

  assert.equal(readGatewayConfig({}), null);
  assert.equal(readGatewayConfig({ AIGAMERIA_API_KEY: '   ' }), null);

  const config = readGatewayConfig({ AIGAMERIA_API_KEY: KEY });
  assert.deepEqual(config, gateway());
  assert.equal(gatewayEndpoint(config!), 'https://aigameria.com/v1/chat/completions');

  // Backend settings may change the default model or base URL; the code stays.
  assert.equal(
    readGatewayConfig({ AIGAMERIA_API_KEY: KEY, AIGAMERIA_MODEL: 'petros-plus' })?.model,
    'petros-plus',
  );
  assert.equal(
    readGatewayConfig({ AIGAMERIA_API_KEY: KEY, AIGAMERIA_BASE_URL: 'https://gateway.example/v1/' })?.baseUrl,
    'https://gateway.example/v1',
  );
  // A plain-http or malformed address is refused rather than sent with the key in clear text.
  assert.equal(
    readGatewayConfig({ AIGAMERIA_API_KEY: KEY, AIGAMERIA_BASE_URL: 'http://gateway.example/v1' }),
    null,
  );
  assert.equal(
    readGatewayConfig({ AIGAMERIA_API_KEY: KEY, AIGAMERIA_BASE_URL: 'not a url' }),
    null,
  );
});

test('the request is OpenAI-compatible and carries the model, messages and limits', () => {
  const messages: Message[] = [
    { role: 'system', content: 'سیستم' },
    { role: 'user', content: 'سلام، حالم کمی بهتر است.' },
  ];
  const body = gatewayRequestBody(gateway(), messages, { maxTokens: 321, temperature: 0.4 });
  assert.equal(body.model, 'petros-auto');
  assert.deepEqual(body.messages, messages);
  assert.equal(body.max_tokens, 321);
  assert.equal(body.temperature, 0.4);
  assert.equal('stream' in body, false);
  assert.equal(JSON.stringify(body).includes(KEY), false);

  const custom = gatewayRequestBody(gateway({ model: 'petros-plus' }), messages, { stream: true });
  assert.equal(custom.model, 'petros-plus');
  assert.equal(custom.stream, true);
});

test('a completion goes to one endpoint with the key only in the Authorization header', async () => {
  let url = '';
  let body = '';
  let authorization = '';
  let contentInBody = '';
  const fetcher = (async (address: string | URL | Request, init?: RequestInit) => {
    url = String(address);
    body = String(init?.body ?? '');
    const headers = (init?.headers ?? {}) as Record<string, string>;
    authorization = headers.authorization ?? '';
    contentInBody = headers['content-type'] ?? '';
    return jsonResponse({
      choices: [{ message: { content: 'بیا یک نفس آرام بکشیم.' } }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    });
  }) as typeof fetch;

  const result = await chatCompletion(gateway(), [{ role: 'user', content: 'سلام' }], { fetcher });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.text, 'بیا یک نفس آرام بکشیم.');
    assert.equal(result.model, 'petros-auto');
    assert.deepEqual(result.usage, { input: 11, output: 7 });
  }
  assert.equal(url, 'https://aigameria.com/v1/chat/completions');
  assert.equal(authorization, `Bearer ${KEY}`);
  assert.match(contentInBody, /application\/json/);
  assert.equal(body.includes(KEY), false);
  assert.equal(body.includes('petros-auto'), true);
  assert.equal(body.includes('سلام'), true);
});

test('content from either a string or content parts is read, and nothing is invented', () => {
  assert.equal(textFromResponse({ choices: [{ message: { content: 'سلام' } }] }), 'سلام');
  assert.equal(
    textFromResponse({ choices: [{ message: { content: [{ type: 'text', text: 'سلام' }] } }] }),
    'سلام',
  );
  assert.equal(textFromResponse({ choices: [{ text: 'plain' }] }), 'plain');
  assert.equal(textFromResponse({ choices: [] }), null);
  assert.equal(textFromResponse({ choices: [{ message: { content: '   ' } }] }), null);
  assert.equal(textFromResponse({ error: { message: 'bad' }, choices: [] }), null);
  assert.equal(textFromResponse(null), null);

  assert.equal(deltaFromResponse({ choices: [{ delta: { content: 'یک' } }] }), 'یک');
  assert.equal(deltaFromResponse({ choices: [{ delta: { role: 'assistant' } }] }), null);

  assert.deepEqual(usageFromResponse({ usage: { prompt_tokens: 3, completion_tokens: 4 } }), { input: 3, output: 4 });
  assert.deepEqual(usageFromResponse({ usage: { input_tokens: 1, output_tokens: 2 } }), { input: 1, output: 2 });
  assert.equal(usageFromResponse({}), null);
});

test('a diagnostic shape names only field names, never content', () => {
  const shape = responseShape({ choices: [{ message: { content: 'secret text' } }] });
  assert.equal(shape.includes('secret text'), false);
  assert.ok(shape.includes('top['));
  assert.equal(responseShape(null), 'nothing');
});

test('a missing key falls back without a request', async () => {
  let called = false;
  const fetcher = (async () => {
    called = true;
    return jsonResponse({});
  }) as typeof fetch;
  const result = await chatCompletion(null, [{ role: 'user', content: 'سلام' }], { fetcher });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.missingConfig, true);
    assert.match(result.problem, /not configured/i);
  }
  assert.equal(called, false);
});

test('a rate limit is reported with its wait, a 5xx is retried once, a 4xx is not retried', async () => {
  const limited = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], {
    fetcher: (async () =>
      new Response('{"error":"rate limit"}', {
        status: 429,
        headers: { 'retry-after': '30' },
      })) as typeof fetch,
  });
  assert.equal(limited.ok, false);
  if (!limited.ok) {
    assert.equal(limited.status, 429);
    assert.equal(limited.retryAfterMs, 30_000);
    assert.match(limited.problem, /rate limiting/);
  }

  let calls = 0;
  const flaky = (async () => {
    calls += 1;
    return calls === 1
      ? new Response('{}', { status: 503 })
      : jsonResponse({ choices: [{ message: { content: 'ok, one slow breath.' } }] });
  }) as typeof fetch;
  const recovered = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], { fetcher: flaky });
  assert.equal(calls, 2);
  assert.equal(recovered.ok, true);

  for (const status of [401, 403]) {
    let attempts = 0;
    const denied = (async () => {
      attempts += 1;
      return new Response('{"error":"denied"}', { status });
    }) as typeof fetch;
    const result = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], { fetcher: denied });
    assert.equal(attempts, 1, `${status} must not be retried`);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.problem, new RegExp(String(status)));
  }
});

test('a network failure, an empty answer and a timeout fall back without leaking the key', async () => {
  const dead = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], {
    retries: 0,
    fetcher: (async () => {
      throw new Error(`connection refused for ${KEY}`);
    }) as typeof fetch,
  });
  assert.equal(dead.ok, false);
  if (!dead.ok) {
    assert.match(dead.problem, /could not be reached/);
    assert.equal(dead.problem.includes(KEY), false);
  }

  const empty = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], { fetcher: answerWith('   ') });
  assert.equal(empty.ok, false);

  const slow = await chatCompletion(gateway(), [{ role: 'user', content: 'hi' }], {
    timeoutMs: 10,
    retries: 0,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.equal(slow.ok, false);
  if (!slow.ok) assert.match(slow.problem, /too long|could not be reached/);
});

test('streaming sends stream: true, decodes split UTF-8 Persian chunks and reports each delta', async () => {
  const first = 'به نظر می‌رسد امروز روز سختی بوده. ';
  const second = 'بیا یک نفس آرام بکشیم.';
  const sse =
    `data: ${JSON.stringify({ choices: [{ delta: { role: 'assistant' } }] })}\n\n` +
    `data: ${JSON.stringify({ choices: [{ delta: { content: first } }] })}\n\n` +
    `data: ${JSON.stringify({ choices: [{ delta: { content: second } }], usage: { prompt_tokens: 9, completion_tokens: 5 } })}\n\n` +
    'data: [DONE]\n\n';
  const bytes = new TextEncoder().encode(sse);
  // Split inside a multi-byte Persian character on purpose.
  let split = Math.floor(bytes.length / 2);
  while (split < bytes.length && (bytes[split] & 0xc0) !== 0x80) split += 1;
  assert.ok(split < bytes.length, 'the test needs a split inside a multi-byte character');
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, split));
      controller.enqueue(bytes.slice(split));
      controller.close();
    },
  });

  let sentBody = '';
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    sentBody = String(init?.body ?? '');
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
  }) as typeof fetch;

  const deltas: string[] = [];
  const result = await streamChatCompletion(
    gateway(),
    [{ role: 'user', content: 'حالم گرفته' }],
    { fetcher },
    (delta) => {
      deltas.push(delta);
    },
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.text, `${first}${second}`);
    assert.equal(result.model, 'petros-auto');
    assert.deepEqual(result.usage, { input: 9, output: 5 });
  }
  assert.deepEqual(deltas, [first, second]);
  assert.equal(sentBody.includes('"stream":true'), true);
  assert.equal(sentBody.includes(KEY), false);
});

test('streaming falls back for a non-SSE JSON reply, a 429 and a missing stream', async () => {
  const json = await streamChatCompletion(
    gateway(),
    [{ role: 'user', content: 'hi' }],
    { fetcher: answerWith('یک پاسخ کوتاه.') },
    () => {},
  );
  assert.equal(json.ok, true);
  if (json.ok) assert.equal(json.text, 'یک پاسخ کوتاه.');

  const limited = await streamChatCompletion(
    gateway(),
    [{ role: 'user', content: 'hi' }],
    {
      fetcher: (async () => new Response('{}', { status: 429 })) as typeof fetch,
    },
    () => {},
  );
  assert.equal(limited.ok, false);
  if (!limited.ok) assert.equal(limited.status, 429);

  const emptyStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.close();
    },
  });
  const empty = await streamChatCompletion(
    gateway(),
    [{ role: 'user', content: 'hi' }],
    {
      fetcher: (async () =>
        new Response(emptyStream, { status: 200, headers: { 'content-type': 'text/event-stream' } })) as typeof fetch,
    },
    () => {},
  );
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.problem, /nothing usable/);
});
