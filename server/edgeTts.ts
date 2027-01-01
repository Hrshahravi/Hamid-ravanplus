/*
 * The keyless Microsoft Edge read-aloud voice for the server TTS adapter.
 *
 * Microsoft's Edge browser reads text aloud through a public WebSocket
 * endpoint that needs no key or account. It offers natural neural voices,
 * including the Persian (Iran) female voice fa-IR-DilaraNeural. This module is
 * a small protocol port of the edge-tts client for Cloudflare Workers: it
 * computes the Sec-MS-GEC v2 token, opens the WebSocket with fetch's Upgrade
 * handshake, sends the speech config and SSML request, and collects the MP3
 * frames until turn.end.
 *
 * It is not a Microsoft-supported API and carries no SLA; every failure is a
 * typed result so the app can fall back to the browser's Persian voice or keep
 * the written answer. No secret or key is involved.
 */
export type EdgeLang = 'fa' | 'en';

export const EDGE_TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
export const EDGE_CHROMIUM_FULL_VERSION = '143.0.3650.75';
export const EDGE_SEC_MS_GEC_VERSION = `2-${EDGE_CHROMIUM_FULL_VERSION}`;
export const EDGE_DEFAULT_VOICE_FA = 'fa-IR-DilaraNeural';
export const EDGE_DEFAULT_VOICE_EN = 'en-US-AriaNeural';
export const EDGE_OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

const EDGE_HOST = 'speech.platform.bing.com/consumer/speech/synthesize/readaloud';
const EDGE_ORIGIN = 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold';
const EDGE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';
const WIN_EPOCH_SECONDS = 11644473600;
const EDGE_TIMEOUT_MS = 15_000;
const EDGE_MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export type EdgeSpeechResult =
  | { ok: true; audio: Uint8Array; contentType: string }
  | { ok: false; kind: 'timeout' | 'provider-error' | 'empty' | 'cancelled'; status?: number; problem: string };

export interface EdgeSpeechRequest {
  text: string;
  lang: EdgeLang;
  voice: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
  nowMs?: number;
}

export interface EdgeSocketEvent {
  data?: unknown;
  code?: number;
  reason?: string;
}

export interface EdgeSocket {
  accept(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: EdgeSocketEvent) => void): void;
}

// ---------------------------------------------------------------------------
// Sec-MS-GEC v2 token (CS64 + keyed SHA-256), the same derivation edge-tts 7.4
// uses. Two little-endian 32-bit words from CS64, then the 32-byte digest.
// ---------------------------------------------------------------------------
const CS64_COEFFICIENTS: ReadonlyArray<readonly [number, number]> = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;

const SHA_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a, 0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];
const SHA_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba, 0xa622ee8c, 0xd1dd9491, 0xc0dd25a0,
  0xf9e70ab6, 0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33, 0xd258b060, 0x72766564,
];
const SHA_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA_ADJUSTMENT = 0xc9dc06a7;
const SHA_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA_SIGMA1_ADJUSTMENT = 0x000b92c0;

const mul = (a: number, b: number): number => Math.imul(a, b) >>> 0;
const add = (a: number, b: number): number => (a + b) >>> 0;
const rol16 = (value: number): number => ((value << 16) | (value >>> 16)) >>> 0;
const rotr = (value: number, bits: number): number => ((value >>> bits) | (value << (32 - bits))) >>> 0;
const sigma0 = (x: number): number => ((x >>> 7) ^ (x << 25) ^ (x >>> 18) ^ (x << 14) ^ (x >>> 3)) >>> 0;
const sigma1 = (x: number): number => ((x >>> 17) ^ (x << 15) ^ (x >>> 19) ^ (x << 13) ^ (x >>> 10)) >>> 0;
const bigSigma0 = (x: number): number => (rotr(x, 2) ^ rotr(x, 13) ^ rotr(x, 22)) >>> 0;
const bigSigma1 = (x: number): number => (rotr(x, 6) ^ rotr(x, 11) ^ rotr(x, 25)) >>> 0;

function expandSchedule(words: number[], first: number): void {
  for (let index = first; index < 64; index += 1) {
    words.push(add(add(sigma1(words[index - 2]), words[index - 7]), add(sigma0(words[index - 15]), words[index - 16])));
  }
}

function sha256Rounds(state: number[], words: number[], firstRound = 0): number[] {
  let [a, b, c, d, e, f, g, h] = state;
  const constants =
    firstRound === 14
      ? [...SHA_ROUND_CONSTANTS.slice(0, 14), SHA_ADJUSTMENT, ...SHA_ROUND_CONSTANTS.slice(15)]
      : SHA_ROUND_CONSTANTS;
  for (let index = firstRound; index < 64; index += 1) {
    const t1 = add(
      add(add(add(h, bigSigma1(e)), (g ^ (e & (f ^ g))) >>> 0), constants[index]),
      words[index],
    );
    const t2 = add(bigSigma0(a), ((a & b) | (c & (a | b))) >>> 0);
    h = g;
    g = f;
    f = e;
    e = add(d, t1);
    d = c;
    c = b;
    b = a;
    a = add(t1, t2);
  }
  return [a, b, c, d, e, f, g, h];
}

function readBigEndianWord(bytes: ArrayLike<number>, offset: number, length: number): number {
  let value = 0;
  for (let index = 0; index < length; index += 1) value = ((value << 8) | bytes[offset + index]) >>> 0;
  return value;
}

function shaInit(data: Uint8Array): number[] {
  const words: number[] = new Array(14).fill(0);
  words.push(readBigEndianWord(data, 0, 3));
  words.push(readBigEndianWord(data, 3, 4));
  for (let index = 16; index < 30; index += 1) {
    let value = SHA_SCHEDULE[index - 16];
    if (index - 2 >= 14) {
      value = add(value, index === 16 ? (sigma1(words[index - 2]) ^ SHA_SIGMA1_ADJUSTMENT) >>> 0 : sigma1(words[index - 2]));
    }
    if (index - 7 >= 14) value = add(value, words[index - 7]);
    if (index - 15 >= 14) {
      value = add(value, index === 29 ? (sigma0(words[index - 15]) ^ SHA_SIGMA0_ADJUSTMENT) >>> 0 : sigma0(words[index - 15]));
    }
    words.push(value);
  }
  words.push(
    add(
      add(add(add(sigma1(words[28]), words[23]), sigma0(words[15])), words[14]),
      (SHA_ADJUSTMENT - SHA_ROUND_CONSTANTS[14]) >>> 0,
    ),
  );
  expandSchedule(words, 31);
  const working = sha256Rounds(SHA_STATE, words, 14);
  return working.map((value, index) => add(value, SHA_INITIAL[index]));
}

function customSha256(data: Uint8Array): Uint8Array {
  const length = 57 + data.length;
  const tail: number[] = Array.from(data.slice(7));
  tail.push(0x80);
  const zeros = (((55 - length) % 64) + 64) % 64;
  for (let index = 0; index < zeros; index += 1) tail.push(0);
  while ((tail.length + 8) % 64 !== 0) tail.push(0);
  const bits = BigInt(length) * 8n;
  for (let shift = 56n; shift >= 0n; shift -= 8n) tail.push(Number((bits >> shift) & 0xffn));
  let state = shaInit(data);
  for (let offset = 0; offset < tail.length; offset += 64) {
    const words: number[] = [];
    for (let index = 0; index < 16; index += 1) words.push(readBigEndianWord(tail, offset + index * 4, 4));
    expandSchedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = working.map((value, index) => add(value, state[index]));
  }
  const out = new Uint8Array(32);
  state.forEach((value, index) => {
    out[index * 4] = value >>> 24;
    out[index * 4 + 1] = (value >>> 16) & 255;
    out[index * 4 + 2] = (value >>> 8) & 255;
    out[index * 4 + 3] = value & 255;
  });
  return out;
}

function wordsLe4Even(data: Uint8Array): number[] {
  const count = Math.ceil(data.length / 4);
  const padded = new Uint8Array(count * 4);
  padded.set(data);
  const view = new DataView(padded.buffer);
  const words: number[] = [];
  for (let index = 0; index < count; index += 1) words.push(view.getUint32(index * 4, true));
  if (words.length % 2) words.push(0);
  return words;
}

function cs64(data: Uint8Array, digest: Uint8Array): [number, number] {
  const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const keyA = (view.getUint32(0, true) | 1) >>> 0;
  const keyB = (view.getUint32(4, true) | 1) >>> 0;
  const factor0 = mul(keyA, CS64_FACTOR);
  const factor1 = mul(keyB, CS64_FACTOR);
  const terms: number[] = [];
  const offsets: number[] = [];
  CS64_COEFFICIENTS.forEach(([coefficient, offset], index) => {
    terms.push(mul(coefficient, index % 2 === 0 ? factor0 : factor1));
    offsets.push(offset >>> 0);
  });
  const prefixed = new Uint8Array(1 + data.length);
  prefixed.set(data, 1);
  wordsLe4Even(prefixed).forEach((word, index) => {
    let term = mul(word, index % 2 === 0 ? keyA : keyB);
    let offset = mul(rol16(word), index % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (index === 0) {
      term = add(term, mul(CS64_ADJUSTMENT0, factor0));
      offset = add(offset, 0x0b1a0000);
    }
    terms.push(term);
    offsets.push(offset);
  });
  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;
  for (let index = 0; index < terms.length; index += 2) {
    const x = terms[index];
    const y = terms[index + 1];
    let t = rol16(add(offsets[index], x));
    let q = mul(t, 0x76f50f34);
    swapAcc = add(swapAcc, add(mul(rol16(q), 0xc3efea97), q));
    t = rol16(add(offsets[index + 1], y));
    q = mul(t, 0x1881ce3c);
    swapLast = add(mul(rol16(q), 0x35bd1ec9), q);
    swapAcc = add(swapAcc, swapLast);
    state = add(mul(state, keyA), x);
    state = mul(rol16(state), 0xcf98b111);
    state = mul(rol16(state), 0x87085b9f);
    state = mul(rol16(state), 0x12ceb96d);
    state = mul(rol16(state), 0x257e1d83);
    acc = add(acc, state);
    t = add(mul(state, keyB), y);
    t = mul(rol16(t), 0xa27416f5);
    t = mul(rol16(t), 0xd38396ff);
    state = mul(rol16(mul(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = add(acc, state);
  }
  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

function littleEndianHex(value: number): string {
  let out = '';
  for (const shift of [0, 8, 16, 24]) {
    out += ((value >>> shift) & 255).toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** The Sec-MS-GEC v2 token for a Unix time in seconds. */
export function edgeSecMsGec(unixSeconds: number): string {
  let ticks = unixSeconds + WIN_EPOCH_SECONDS;
  ticks -= ticks % 300;
  const windowsTicks = BigInt(Math.round(ticks)) * 10000000n;
  const data = textEncoder.encode(`${windowsTicks.toString()}${EDGE_TRUSTED_CLIENT_TOKEN}`);
  const digest = customSha256(data);
  const [a, b] = cs64(data, digest);
  const sha = [...digest].map((value) => value.toString(16).toUpperCase().padStart(2, '0')).join('');
  return `${littleEndianHex(a)}${littleEndianHex(b)}-${sha}`;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
}

export function edgeWebSocketUrl(token: string, connectionId: string): string {
  return (
    `https://${EDGE_HOST}/edge/v1?TrustedClientToken=${EDGE_TRUSTED_CLIENT_TOKEN}` +
    `&ConnectionId=${connectionId}&Sec-MS-GEC=${token}&Sec-MS-GEC-Version=${EDGE_SEC_MS_GEC_VERSION}`
  );
}

/** Headers for the upgrade request; no credential is involved. */
export function edgeHeaders(muid: string): Record<string, string> {
  return {
    Upgrade: 'websocket',
    Origin: EDGE_ORIGIN,
    'User-Agent': EDGE_USER_AGENT,
    Pragma: 'no-cache',
    'Cache-Control': 'no-cache',
    Cookie: `muid=${muid};`,
  };
}

const EDGE_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EDGE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The UTC timestamp format the Edge protocol expects in X-Timestamp headers. */
export function edgeDate(nowMs: number): string {
  const date = new Date(nowMs);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${EDGE_DAYS[date.getUTCDay()]} ${EDGE_MONTHS[date.getUTCMonth()]} ${pad(date.getUTCDate())} ` +
    `${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ` +
    'GMT+0000 (Coordinated Universal Time)'
  );
}

export function edgeSpeechConfigMessage(nowMs: number): string {
  return (
    `X-Timestamp:${edgeDate(nowMs)}\r\n` +
    'Content-Type:application/json; charset=utf-8\r\n' +
    'Path:speech.config\r\n\r\n' +
    '{"context":{"synthesis":{"audio":{"metadataoptions":' +
    '{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},' +
    `"outputFormat":"${EDGE_OUTPUT_FORMAT}"}}}}\r\n`
  );
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(text: string): string {
  return escapeXml(text).replace(/'/g, '&apos;').replace(/"/g, '&quot;');
}

/** Removes characters that are not valid in XML, emoji, and Persian letter/digit variants. */
export function sanitizeEdgeText(text: string, lang: EdgeLang = 'fa'): string {
  let value = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, ' ')
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1 ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/\.{3,}/g, '…');
  if (lang === 'fa') {
    value = value
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u0660-\u0669]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0x0660 + 0x06f0))
      .replace(/[0-9]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 48 + 0x06f0));
  }
  return value.replace(/\s+/g, ' ').trim();
}

export function edgeSsml(voice: string, text: string, lang: EdgeLang): string {
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${locale}'>` +
    `<voice name='${escapeAttribute(voice)}'>` +
    `<prosody pitch='+0Hz' rate='+0%' volume='+0%'>${escapeXml(text)}</prosody>` +
    '</voice></speak>'
  );
}

export function edgeSsmlMessage(requestId: string, nowMs: number, ssml: string): string {
  return (
    `X-RequestId:${requestId}\r\n` +
    'Content-Type:application/ssml+xml\r\n' +
    `X-Timestamp:${edgeDate(nowMs)}Z\r\n` +
    'Path:ssml\r\n\r\n' +
    ssml
  );
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function messageBytes(data: unknown): Promise<Uint8Array | null> {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Object.prototype.toString.call(data) === '[object ArrayBuffer]') return new Uint8Array(data as ArrayBuffer);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      return new Uint8Array(await data.arrayBuffer());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Synthesizes one sentence with the keyless Edge read-aloud voice. Never
 * throws; every failure is a typed result with a plain reason.
 */
export async function synthesizeEdgeSpeech(request: EdgeSpeechRequest): Promise<EdgeSpeechResult> {
  const text = sanitizeEdgeText(request.text, request.lang);
  if (!text) return { ok: false, kind: 'empty', problem: 'There is no text to speak.' };
  if (request.signal?.aborted) {
    return { ok: false, kind: 'cancelled', problem: 'The speech request was cancelled.' };
  }
  const fetcher = request.fetcher ?? fetch;
  const timeoutMs = request.timeoutMs ?? EDGE_TIMEOUT_MS;
  const nowMs = request.nowMs ?? Date.now();
  const token = edgeSecMsGec(nowMs / 1000);
  const connectionId = randomHex(16);
  const controller = new AbortController();

  let done = false;
  let socket: EdgeSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;
  let cancelled = false;
  const chunks: Uint8Array[] = [];
  let total = 0;

  let resolveResult: (result: EdgeSpeechResult) => void = () => {};
  const resultPromise = new Promise<EdgeSpeechResult>((resolve) => {
    resolveResult = resolve;
  });
  const finish = (result: EdgeSpeechResult): void => {
    if (done) return;
    done = true;
    if (timer !== null) clearTimeout(timer);
    request.signal?.removeEventListener('abort', onAbort);
    try {
      socket?.close();
    } catch {
      // The connection was already closed.
    }
    resolveResult(result);
  };
  const onAbort = (): void => {
    cancelled = true;
    controller.abort();
    finish({ ok: false, kind: 'cancelled', problem: 'The speech request was cancelled.' });
  };
  request.signal?.addEventListener('abort', onAbort, { once: true });
  if (typeof setTimeout === 'function' && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      finish({ ok: false, kind: 'timeout', problem: 'The speech service took too long to answer.' });
    }, timeoutMs);
  }

  let response: Response;
  try {
    response = await fetcher(edgeWebSocketUrl(token, connectionId), {
      headers: edgeHeaders(randomHex(16).toUpperCase()),
      signal: controller.signal,
    });
  } catch {
    if (cancelled) return { ok: false, kind: 'cancelled', problem: 'The speech request was cancelled.' };
    if (timedOut) return { ok: false, kind: 'timeout', problem: 'The speech service took too long to answer.' };
    return { ok: false, kind: 'provider-error', problem: 'The speech service could not be reached.' };
  }
  if (done) return resultPromise;
  const ws = (response as unknown as { webSocket?: EdgeSocket }).webSocket;
  if (!ws) {
    const status = response.status;
    finish({
      ok: false,
      kind: 'provider-error',
      status,
      problem: status >= 400 ? `The speech service answered ${status}.` : 'The speech service did not open a voice connection.',
    });
    return resultPromise;
  }
  socket = ws;
  try {
    ws.accept();
  } catch {
    finish({ ok: false, kind: 'provider-error', problem: 'The speech service connection could not be opened.' });
    return resultPromise;
  }

  const handleMessage = async (data: unknown): Promise<void> => {
    if (done) return;
    if (typeof data === 'string') {
      if (data.includes('Path:turn.end')) {
        const audio = concatChunks(chunks);
        if (audio.length === 0) {
          finish({ ok: false, kind: 'empty', problem: 'The speech service answered with no audio.' });
        } else {
          finish({ ok: true, audio, contentType: 'audio/mpeg' });
        }
      }
      return;
    }
    const bytes = await messageBytes(data);
    if (!bytes || bytes.length < 2 || done) return;
    const headerLength = (bytes[0] << 8) | bytes[1];
    if (headerLength + 2 > bytes.length) return;
    const header = textDecoder.decode(bytes.slice(2, 2 + headerLength));
    if (!header.includes('Path:audio')) return;
    const payload = bytes.slice(2 + headerLength);
    if (payload.length === 0) return;
    total += payload.length;
    if (total > EDGE_MAX_AUDIO_BYTES) {
      finish({ ok: false, kind: 'provider-error', problem: 'The speech audio is too large.' });
      return;
    }
    chunks.push(payload);
  };

  let processing: Promise<void> = Promise.resolve();
  ws.addEventListener('message', (event) => {
    const data = event.data;
    processing = processing
      .then(() => handleMessage(data))
      .catch(() => {
        if (!done) finish({ ok: false, kind: 'provider-error', problem: 'The speech response could not be read.' });
      });
  });
  ws.addEventListener('close', (event) => {
    void processing.then(() => {
      if (done) return;
      const code = typeof event.code === 'number' && event.code ? ` (${event.code})` : '';
      finish({
        ok: false,
        kind: 'provider-error',
        problem: `The speech service closed the connection before the audio finished${code}.`,
      });
    });
  });
  ws.addEventListener('error', () => {
    if (done) return;
    finish({ ok: false, kind: 'provider-error', problem: 'The speech service connection failed.' });
  });

  try {
    ws.send(edgeSpeechConfigMessage(nowMs));
    ws.send(edgeSsmlMessage(randomHex(16), nowMs, edgeSsml(request.voice, text, request.lang)));
  } catch {
    finish({ ok: false, kind: 'provider-error', problem: 'The speech request could not be sent.' });
  }
  return resultPromise;
}
