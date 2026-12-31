/*
 * The server-side Persian voice adapter.
 *
 * The browser's installed voices vary by device and are sometimes missing
 * entirely. This module is a provider-independent TTS adapter with two
 * providers chosen by Worker variables:
 *
 *  - `edge` (default in this deployment): the keyless Microsoft Edge
 *    read-aloud neural voice (fa-IR-DilaraNeural, Persian female), through
 *    `server/edgeTts.ts`. No key, account or paid service is involved.
 *  - `openai-compatible`: any TTS service speaking the common OpenAI
 *    audio/speech shape (for example a future Petros TTS endpoint):
 *
 *      POST <TTS_PROVIDER_URL><TTS_PROVIDER_PATH>
 *      { "model": "...", "input": "متن", "voice": "...", "response_format": "mp3",
 *        "language": "fa" }
 *      -> audio bytes, or a JSON body with base64 audio.
 *
 * It is configured only from Worker secrets/variables and is never called from
 * the browser directly. With no provider configured the Worker reports the
 * server voice as unavailable (HTTP 503) and the app falls back to the
 * browser's Persian voice (or written answers).
 */
import {
  EDGE_DEFAULT_VOICE_EN,
  EDGE_DEFAULT_VOICE_FA,
  synthesizeEdgeSpeech,
} from './edgeTts.ts';

export type TtsLang = 'fa' | 'en';
export type TtsProvider = 'edge' | 'openai-compatible';

export interface TtsConfig {
  provider: TtsProvider;
  baseUrl: string;
  path: string;
  model: string;
  voiceFa: string;
  voiceEn: string;
  apiKey: string;
  responseFormat: string;
}

export interface TtsEnv {
  TTS_PROVIDER?: string;
  TTS_PROVIDER_URL?: string;
  TTS_PROVIDER_PATH?: string;
  TTS_MODEL?: string;
  TTS_VOICE_FA?: string;
  TTS_VOICE_EN?: string;
  TTS_API_KEY?: string;
  TTS_RESPONSE_FORMAT?: string;
}

export const TTS_MAX_TEXT = 600;
const TTS_DEFAULT_TIMEOUT_MS = 15_000;
const TTS_MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export type TtsFailureKind = 'not-configured' | 'timeout' | 'provider-error' | 'empty' | 'cancelled';

export type TtsResult =
  | { ok: true; audio: Uint8Array; contentType: string }
  | { ok: false; kind: TtsFailureKind; problem: string; status?: number };

function normalizedPath(raw: string | undefined): string {
  const value = (raw ?? '/audio/speech').trim() || '/audio/speech';
  return value.startsWith('/') ? value : `/${value}`;
}

/** Reads the adapter configuration from Worker settings; null means not configured. */
export function readTtsConfig(env: TtsEnv | Record<string, string | undefined>): TtsConfig | null {
  const values = env as Record<string, string | undefined>;
  const provider = (values.TTS_PROVIDER ?? '').trim().toLowerCase();
  if (provider === 'edge') {
    const voiceFa = (values.TTS_VOICE_FA ?? '').trim() || EDGE_DEFAULT_VOICE_FA;
    const voiceEn = (values.TTS_VOICE_EN ?? '').trim() || EDGE_DEFAULT_VOICE_EN;
    return {
      provider: 'edge',
      baseUrl: '',
      path: '',
      model: 'edge-neural',
      voiceFa,
      voiceEn,
      apiKey: '',
      responseFormat: 'mp3',
    };
  }
  const raw = (values.TTS_PROVIDER_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  if (!/^https:\/\/[a-z0-9.-]+(\/|$)/i.test(raw)) return null;
  const model = (values.TTS_MODEL ?? 'tts-1').trim() || 'tts-1';
  const voiceFa = (values.TTS_VOICE_FA ?? 'fa-IR').trim() || 'fa-IR';
  const voiceEn = (values.TTS_VOICE_EN ?? voiceFa).trim() || voiceFa;
  return {
    provider: 'openai-compatible',
    baseUrl: raw,
    path: normalizedPath(values.TTS_PROVIDER_PATH),
    model,
    voiceFa,
    voiceEn,
    apiKey: (values.TTS_API_KEY ?? '').trim(),
    responseFormat: (values.TTS_RESPONSE_FORMAT ?? 'mp3').trim() || 'mp3',
  };
}

export function ttsEndpoint(config: TtsConfig): string {
  return `${config.baseUrl}${config.path}`;
}

export function ttsRequestBody(
  config: TtsConfig,
  text: string,
  lang: TtsLang,
): Record<string, unknown> {
  return {
    model: config.model,
    input: text,
    voice: lang === 'fa' ? config.voiceFa : config.voiceEn,
    response_format: config.responseFormat,
    language: lang,
  };
}

function base64ToBytes(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    if (binary.length === 0 || binary.length > TTS_MAX_AUDIO_BYTES) return null;
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

function contentTypeForFormat(format: string): string {
  switch (format.toLowerCase()) {
    case 'wav':
      return 'audio/wav';
    case 'ogg':
    case 'opus':
      return 'audio/ogg';
    case 'aac':
      return 'audio/aac';
    case 'mp3':
    default:
      return 'audio/mpeg';
  }
}

function readJsonAudio(body: unknown, fallbackContentType: string): { audio: Uint8Array; contentType: string } | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const candidate =
    typeof record.audio_base64 === 'string'
      ? record.audio_base64
      : typeof record.audio === 'string'
        ? record.audio
        : typeof record.data === 'string'
          ? record.data
          : null;
  if (!candidate) return null;
  const bytes = base64ToBytes(candidate);
  if (!bytes) return null;
  const type =
    typeof record.content_type === 'string' && record.content_type.startsWith('audio/')
      ? record.content_type
      : typeof record.contentType === 'string' && record.contentType.startsWith('audio/')
        ? record.contentType
        : fallbackContentType;
  return { audio: bytes, contentType: type };
}

export interface TtsSynthesizeOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/**
 * Synthesizes one spoken sentence through the configured provider. Never
 * throws; every failure is a typed result the Worker can answer honestly.
 */
export async function synthesizeSpeech(
  config: TtsConfig | null,
  text: string,
  lang: TtsLang,
  options: TtsSynthesizeOptions = {},
): Promise<TtsResult> {
  const clean = text.trim();
  if (!config) {
    return {
      ok: false,
      kind: 'not-configured',
      problem: 'The server Persian voice is not configured on this deployment.',
    };
  }
  if (!clean || clean.length > TTS_MAX_TEXT) {
    return {
      ok: false,
      kind: 'provider-error',
      status: 422,
      problem: clean ? `The text is longer than ${TTS_MAX_TEXT} characters.` : 'The text is empty.',
    };
  }
  if (config.provider === 'edge') {
    const result = await synthesizeEdgeSpeech({
      text: clean,
      lang,
      voice: lang === 'fa' ? config.voiceFa : config.voiceEn,
      fetcher: options.fetcher,
      timeoutMs: options.timeoutMs,
      signal: options.signal,
    });
    return result.ok ? result : { ok: false, kind: result.kind, status: result.status, problem: result.problem };
  }
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  let cancelled = false;
  const timer =
    typeof setTimeout === 'function'
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, options.timeoutMs ?? TTS_DEFAULT_TIMEOUT_MS)
      : null;
  const external = options.signal;
  const onAbort = () => {
    cancelled = true;
    controller.abort();
  };
  if (external) {
    if (external.aborted) onAbort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    accept: `audio/*, application/json`,
  };
  if (config.apiKey) headers.authorization = `Bearer ${config.apiKey}`;
  try {
    let response: Response;
    try {
      response = await fetcher(ttsEndpoint(config), {
        method: 'POST',
        headers,
        body: JSON.stringify(ttsRequestBody(config, clean, lang)),
        signal: controller.signal,
      });
    } catch {
      if (cancelled) return { ok: false, kind: 'cancelled', problem: 'The speech request was cancelled.' };
      if (timedOut) {
        return {
          ok: false,
          kind: 'timeout',
          problem: 'The speech service took too long to answer.',
        };
      }
      return {
        ok: false,
        kind: 'provider-error',
        problem: 'The speech service could not be reached.',
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        kind: 'provider-error',
        status: response.status,
        problem: `The speech service answered ${response.status}.`,
      };
    }
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const fallbackType = contentTypeForFormat(config.responseFormat);
    if (type.startsWith('audio/') || type === 'application/octet-stream') {
      let buffer: ArrayBuffer;
      try {
        buffer = await response.arrayBuffer();
      } catch {
        if (cancelled) return { ok: false, kind: 'cancelled', problem: 'The speech request was cancelled.' };
        if (timedOut) {
          return { ok: false, kind: 'timeout', problem: 'The speech service took too long to answer.' };
        }
        return { ok: false, kind: 'provider-error', problem: 'The speech audio could not be read.' };
      }
      if (!buffer || buffer.byteLength === 0) {
        return { ok: false, kind: 'empty', problem: 'The speech service answered with no audio.' };
      }
      if (buffer.byteLength > TTS_MAX_AUDIO_BYTES) {
        return { ok: false, kind: 'provider-error', problem: 'The speech audio is too large.' };
      }
      return {
        ok: true,
        audio: new Uint8Array(buffer),
        contentType: type.startsWith('audio/') ? type : fallbackType,
      };
    }
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    const fromJson = readJsonAudio(parsed, fallbackType);
    if (fromJson) return { ok: true, ...fromJson };
    return {
      ok: false,
      kind: 'empty',
      problem: 'The speech service answered with nothing usable.',
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (external) external.removeEventListener('abort', onAbort);
  }
}

/** A small status object for the client, with no key or provider URL exposed. */
export function ttsStatus(config: TtsConfig | null): {
  ok: true;
  configured: boolean;
  provider: string | null;
  voice: string | null;
} {
  return {
    ok: true,
    configured: Boolean(config),
    provider: config ? config.provider : null,
    voice: config ? config.voiceFa : null,
  };
}
