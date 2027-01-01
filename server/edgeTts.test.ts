import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EDGE_SEC_MS_GEC_VERSION,
  edgeDate,
  edgeHeaders,
  edgeSecMsGec,
  edgeSpeechConfigMessage,
  edgeSsml,
  edgeSsmlMessage,
  edgeWebSocketUrl,
  sanitizeEdgeText,
  synthesizeEdgeSpeech,
  type EdgeSocket,
  type EdgeSocketEvent,
} from './edgeTts.ts';

class FakeSocket implements EdgeSocket {
  sent: string[] = [];
  accepted = false;
  closed = false;
  private listeners = new Map<string, Array<(event: EdgeSocketEvent) => void>>();

  accept(): void {
    this.accepted = true;
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
  }

  addEventListener(type: string, listener: (event: EdgeSocketEvent) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, event: EdgeSocketEvent = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

function audioFrame(payload: Uint8Array): ArrayBuffer {
  const header = new TextEncoder().encode('Path:audio\r\nContent-Type:audio/mpeg\r\n');
  const frame = new Uint8Array(2 + header.length + payload.length);
  frame[0] = header.length >> 8;
  frame[1] = header.length & 0xff;
  frame.set(header, 2);
  frame.set(payload, 2 + header.length);
  return frame.buffer;
}

function fakeFetch(
  socket: FakeSocket | null,
  capture?: { url?: string; headers?: Record<string, string> },
  status = 101,
): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    if (capture) {
      capture.url = String(url);
      capture.headers = (init?.headers ?? {}) as Record<string, string>;
    }
    return { status, webSocket: socket } as unknown as Response;
  }) as typeof fetch;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('the Sec-MS-GEC v2 token is deterministic within a five-minute window and well formed', () => {
  const base = 1_700_000_100;
  const token = edgeSecMsGec(base);
  assert.match(token, /^[0-9A-F]{16}-[0-9A-F]{64}$/);
  assert.equal(edgeSecMsGec(base + 299), token);
  assert.notEqual(edgeSecMsGec(base + 300), token);
  assert.equal(token.includes('6A5AA1D4EAFF4E9FB37E23D68491D6F4'), false);
  assert.equal(EDGE_SEC_MS_GEC_VERSION, '2-143.0.3650.75');
});

test('the Edge request carries the protocol headers and SSML for the Persian voice', () => {
  const url = edgeWebSocketUrl('ABCDEF0123456789-' + 'A'.repeat(64), 'conn123');
  assert.match(url, /^https:\/\/speech\.platform\.bing\.com\/consumer\/speech\/synthesize\/readaloud\/edge\/v1\?/);
  assert.match(url, /TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4/);
  assert.match(url, /ConnectionId=conn123/);
  assert.match(url, /Sec-MS-GEC=ABCDEF0123456789-AAAA/);
  assert.match(url, /Sec-MS-GEC-Version=2-143\.0\.3650\.75/);
  const headers = edgeHeaders('ABCDEF0123456789ABCDEF0123456789');
  assert.equal(headers.Upgrade, 'websocket');
  assert.equal(headers.Origin, 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold');
  assert.match(headers['User-Agent'], /Edg\/143\./);
  assert.equal(headers.Cookie, 'muid=ABCDEF0123456789ABCDEF0123456789;');
  assert.equal(edgeDate(Date.UTC(2026, 11, 31, 21, 30, 5)), 'Thu Dec 31 2026 21:30:05 GMT+0000 (Coordinated Universal Time)');
  const config = edgeSpeechConfigMessage(1_700_000_000_000);
  assert.match(config, /Path:speech\.config\r\n\r\n/);
  assert.match(config, /audio-24khz-48kbitrate-mono-mp3/);
  const ssml = edgeSsml('fa-IR-DilaraNeural', 'سلام <نور> & دوست', 'fa');
  assert.match(ssml, /xml:lang='fa-IR'/);
  assert.match(ssml, /name='fa-IR-DilaraNeural'/);
  assert.match(ssml, /سلام &lt;نور&gt; &amp; دوست/);
  const message = edgeSsmlMessage('req1', 1_700_000_000_000, ssml);
  assert.match(message, /^X-RequestId:req1\r\nContent-Type:application\/ssml\+xml\r\nX-Timestamp:/);
  assert.match(message, /Path:ssml\r\n\r\n<speak/);
  assert.equal(sanitizeEdgeText('  سلام\u0000\u0007  دنیا  '), 'سلام دنیا');
  assert.equal(sanitizeEdgeText('كلمه‌ی عربي 1403'), 'کلمه‌ی عربی ۱۴۰۳');
  assert.equal(sanitizeEdgeText('سلام 😊...'), 'سلام …');
  assert.equal(sanitizeEdgeText('5 minutes', 'en'), '5 minutes');
});

test('an Edge synthesis returns the joined MP3 audio frames when turn.end arrives', async () => {
  const socket = new FakeSocket();
  const capture: { url?: string; headers?: Record<string, string> } = {};
  const pending = synthesizeEdgeSpeech({
    text: 'سلام، من نور هستم.',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    fetcher: fakeFetch(socket, capture),
    nowMs: 1_700_000_000_000,
    timeoutMs: 500,
  });
  await tick();
  assert.equal(socket.accepted, true);
  assert.equal(socket.sent.length, 2);
  assert.match(socket.sent[1], /<voice name='fa-IR-DilaraNeural'>/);
  assert.match(capture.url ?? '', /Sec-MS-GEC=/);
  assert.equal(capture.headers?.Upgrade, 'websocket');
  socket.emit('message', { data: audioFrame(new Uint8Array([1, 2, 3])) });
  socket.emit('message', { data: audioFrame(new Uint8Array([4, 5])) });
  socket.emit('message', { data: 'X-RequestId:x\r\nPath:turn.end\r\n\r\n' });
  const result = await pending;
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual([...result.audio], [1, 2, 3, 4, 5]);
    assert.equal(result.contentType, 'audio/mpeg');
  }
  assert.equal(socket.closed, true);
});

test('Edge failures are typed: no audio, early close, unreachable, refused and cancelled', async () => {
  const emptySocket = new FakeSocket();
  const empty = synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    fetcher: fakeFetch(emptySocket),
    timeoutMs: 500,
  });
  await tick();
  emptySocket.emit('message', { data: 'Path:turn.end\r\n\r\n' });
  const emptyResult = await empty;
  assert.equal(emptyResult.ok, false);
  if (!emptyResult.ok) assert.equal(emptyResult.kind, 'empty');

  const closeSocket = new FakeSocket();
  const early = synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    fetcher: fakeFetch(closeSocket),
    timeoutMs: 500,
  });
  await tick();
  closeSocket.emit('close', { code: 1006 });
  const earlyResult = await early;
  assert.equal(earlyResult.ok, false);
  if (!earlyResult.ok) {
    assert.equal(earlyResult.kind, 'provider-error');
    assert.match(earlyResult.problem, /closed the connection/);
  }

  const unreachable = await synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    timeoutMs: 500,
    fetcher: (async () => {
      throw new TypeError('offline');
    }) as typeof fetch,
  });
  assert.equal(unreachable.ok, false);
  if (!unreachable.ok) assert.match(unreachable.problem, /could not be reached/);

  const refused = await synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    timeoutMs: 500,
    fetcher: fakeFetch(null, undefined, 403),
  });
  assert.equal(refused.ok, false);
  if (!refused.ok) {
    assert.equal(refused.status, 403);
    assert.match(refused.problem, /403/);
  }

  const controller = new AbortController();
  const waiting = synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    timeoutMs: 500,
    signal: controller.signal,
    fetcher: (async (_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  controller.abort();
  const cancelled = await waiting;
  assert.equal(cancelled.ok, false);
  if (!cancelled.ok) assert.equal(cancelled.kind, 'cancelled');
});

test('Edge synthesis times out without hanging and ignores a silent socket afterwards', async () => {
  const socket = new FakeSocket();
  const result = await synthesizeEdgeSpeech({
    text: 'سلام',
    lang: 'fa',
    voice: 'fa-IR-DilaraNeural',
    fetcher: fakeFetch(socket),
    timeoutMs: 15,
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.kind, 'timeout');
  assert.equal(socket.closed, true);
});
