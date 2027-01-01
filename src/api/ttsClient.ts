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
  options: {
    timeoutMs?: number;
    fetcher?: typeof fetch;
    signal?: AbortSignal;
    apiUrl?: string;
    retries?: number;
    retryDelayMs?: number;
  } = {},
): Promise<ServerTtsOutcome> {
  const endpoint = ttsUrlFor('/tts', options.apiUrl);
  if (!endpoint) {
    return {
      ok: false,
      kind: 'not-configured',
      problem: 'The server voice endpoint is not configured for this build.',
    };
  }
  if (options.signal?.aborted) {
    return {
      ok: false,
      kind: 'cancelled',
      problem: 'The speech request was cancelled.',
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
  const retries = Math.max(0, Math.min(2, Math.floor(options.retries ?? 1)));
  const retryDelay = Math.max(0, options.retryDelayMs ?? 400);
  const waitForRetry = (delayMs: number): Promise<boolean> =>
    new Promise((resolve) => {
      if (controller.signal.aborted) {
        resolve(false);
        return;
      }
      let finished = false;
      let waitTimer: ReturnType<typeof setTimeout> | null = null;
      const finish = (value: boolean) => {
        if (finished) return;
        finished = true;
        if (waitTimer !== null) clearTimeout(waitTimer);
        controller.signal.removeEventListener('abort', onAbort);
        resolve(value);
      };
      const onAbort = () => finish(false);
      if (typeof setTimeout === 'function') {
        waitTimer = setTimeout(() => finish(true), delayMs);
      }
      controller.signal.addEventListener('abort', onAbort, { once: true });
    });
  const cancelledOrTimedOut = (): ServerTtsOutcome => ({
    ok: false,
    kind: timedOut ? 'timeout' : 'cancelled',
    problem: timedOut
      ? 'The speech service took too long to answer.'
      : 'The speech request was cancelled.',
  });
  try {
    let lastFailure: ServerTtsOutcome = {
      ok: false,
      kind: 'failed',
      problem: 'The speech service could not be reached.',
    };
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (controller.signal.aborted) return cancelledOrTimedOut();
      let response: Response;
      try {
        response = await (options.fetcher ?? fetch)(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text, lang }),
          signal: controller.signal,
        });
      } catch {
        if (controller.signal.aborted) return cancelledOrTimedOut();
        lastFailure = {
          ok: false,
          kind: 'failed',
          problem: 'The speech service could not be reached.',
        };
        if (attempt < retries) {
          if (!(await waitForRetry(retryDelay * (attempt + 1)))) return cancelledOrTimedOut();
          continue;
        }
        return lastFailure;
      }
      if (!response.ok) {
        let body: Record<string, unknown> = {};
        try {
          body = (await response.json()) as Record<string, unknown>;
        } catch {
          body = {};
        }
        const kind = body.kind === 'not-configured' ? 'not-configured' : 'failed';
        const failure: ServerTtsOutcome = {
          ok: false,
          kind,
          status: response.status,
          problem:
            typeof body.problem === 'string'
              ? body.problem
              : `The speech service answered ${response.status}.`,
        };
        const retryable =
          kind !== 'not-configured' &&
          response.status >= 500 &&
          response.status !== 501 &&
          response.status !== 505;
        if (retryable && attempt < retries) {
          if (!(await waitForRetry(retryDelay * (attempt + 1)))) return cancelledOrTimedOut();
          continue;
        }
        if (controller.signal.aborted) return cancelledOrTimedOut();
        return failure;
      }
      const contentType = (response.headers.get('content-type') ?? 'audio/mpeg')
        .split(';')[0]
        .trim();
      let audio: Blob;
      try {
        audio = await response.blob();
      } catch {
        if (controller.signal.aborted) return cancelledOrTimedOut();
        lastFailure = {
          ok: false,
          kind: 'failed',
          problem: 'The speech audio could not be read.',
        };
        if (attempt < retries) {
          if (!(await waitForRetry(retryDelay * (attempt + 1)))) return cancelledOrTimedOut();
          continue;
        }
        return lastFailure;
      }
      if (audio.size === 0 || !contentType.toLowerCase().startsWith('audio/')) {
        lastFailure = {
          ok: false,
          kind: 'failed',
          problem:
            audio.size === 0
              ? 'The speech service returned empty audio.'
              : 'The speech service returned no audio.',
        };
        if (attempt < retries) {
          if (!(await waitForRetry(retryDelay * (attempt + 1)))) return cancelledOrTimedOut();
          continue;
        }
        return lastFailure;
      }
      return { ok: true, audio, contentType };
    }
    return controller.signal.aborted ? cancelledOrTimedOut() : lastFailure;
  } finally {
    if (timer !== null) clearTimeout(timer);
    unlink();
  }
}
