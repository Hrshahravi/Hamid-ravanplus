/*
 * The browser's client for the Worker's server-side voice route.
 *
 * The Worker owns the TTS provider and its optional key; the browser only sees
 * a public endpoint and receives audio bytes (or a typed failure). A deployment
 * without a configured provider answers `configured:false` / kind
 * `not-configured`, and the caller keeps the existing browser voice or written
 * answers. Nothing here is ever reported as an AI conversation failure.
 */
import { chatApiUrl } from './chatClient';

export type ServerTtsFailureKind = 'not-configured' | 'timeout' | 'cancelled' | 'failed';

export type ServerTtsOutcome =
  | { ok: true; audio: Blob; contentType: string }
  | { ok: false; kind: ServerTtsFailureKind; problem: string; status?: number };

export interface TtsStatus {
  configured: boolean;
  provider: string | null;
}

/** The /tts path on the same Worker origin as the chat endpoint. */
export function ttsUrlFor(path: '/tts' | '/tts/status', apiUrl: string = chatApiUrl): string | null {
  const value = (apiUrl ?? '').trim();
  if (!/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    url.pathname = path;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

function linkAbort(controller: AbortController, signal: AbortSignal | undefined): () => void {
  if (!signal) return () => {};
  if (signal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  return () => signal.removeEventListener('abort', onAbort);
}

/** Reads whether a server voice is configured; false on any failure. */
export async function fetchTtsStatus(
  options: { timeoutMs?: number; fetcher?: typeof fetch; apiUrl?: string } = {},
): Promise<TtsStatus> {
  const endpoint = ttsUrlFor('/tts/status', options.apiUrl);
  if (!endpoint) return { configured: false, provider: null };
  const controller = new AbortController();
  const timer =
    typeof setTimeout === 'function'
      ? setTimeout(() => controller.abort(), options.timeoutMs ?? 4_000)
      : null;
  try {
    const response = await (options.fetcher ?? fetch)(endpoint, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return { configured: false, provider: null };
    const body = (await response.json()) as { configured?: unknown; provider?: unknown };
    return {
      configured: body.configured === true,
      provider: typeof body.provider === 'string' ? body.provider : null,
    };
  } catch {
    return { configured: false, provider: null };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/** Synthesizes one short sentence on the Worker and returns the audio blob. */
export async function synthesizeServerSpeech(
  text: string,
  lang: 'fa' | 'en',
  options: { timeoutMs?: number; fetcher?: typeof fetch; signal?: AbortSignal; apiUrl?: string } = {},
): Promise<ServerTtsOutcome> {
  const endpoint = ttsUrlFor('/tts', options.apiUrl);
  if (!endpoint) {
    return {
      ok: false,
      kind: 'not-configured',
      problem: 'The server voice endpoint is not configured for this build.',
    };
  }
  const controller = new AbortController();
  const unlink = linkAbort(controller, options.signal);
  let timedOut = false;
  const timer =
    typeof setTimeout === 'function'
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, options.timeoutMs ?? 25_000)
      : null;
  try {
    const response = await (options.fetcher ?? fetch)(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: controller.signal,
    });
    if (!response.ok) {
      let body: Record<string, unknown> = {};
      try {
        body = (await response.json()) as Record<string, unknown>;
      } catch {
        body = {};
      }
      const kind =
        body.kind === 'not-configured'
          ? 'not-configured'
          : response.status === 429
            ? 'failed'
            : 'failed';
      return {
        ok: false,
        kind,
        status: response.status,
        problem:
          typeof body.problem === 'string'
            ? body.problem
            : `The speech service answered ${response.status}.`,
      };
    }
    const contentType = (response.headers.get('content-type') ?? 'audio/mpeg').split(';')[0].trim();
    const audio = await response.blob();
    if (audio.size === 0) {
      return { ok: false, kind: 'failed', problem: 'The speech service returned empty audio.' };
    }
    return { ok: true, audio, contentType };
  } catch {
    if (controller.signal.aborted) {
      return {
        ok: false,
        kind: timedOut ? 'timeout' : 'cancelled',
        problem: timedOut
          ? 'The speech service took too long to answer.'
          : 'The speech request was cancelled.',
      };
    }
    return { ok: false, kind: 'failed', problem: 'The speech service could not be reached.' };
  } finally {
    if (timer !== null) clearTimeout(timer);
    unlink();
  }
}
