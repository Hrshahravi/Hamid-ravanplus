/*
 * The browser's only way to a real model answer.
 *
 * The Worker URL is a public address, not a secret, so it is read from the build
 * (`VITE_CHAT_API_URL`), with a runtime override for tests and for an operator
 * who needs to point a deployed build at another host without rebuilding.
 *
 * The Worker proxies every request to the single Petros AI gateway; the browser
 * never holds a provider key. Streaming is requested on the same `/chat` route
 * (`stream: true`); the Worker answers SSE and non-streaming JSON is still
 * accepted, so an older deployment or a test stub keeps working.
 *
 * When no address exists the caller is told `local`, and the UI says so; the
 * local engine is never used to cover a failed request. A failure is a failure:
 * a 429, a 5xx, a timeout or an unreadable body returns `error` with a sentence a
 * person can read in their own language, and the UI shows it as a failure.
 */
export type ChatOutcome =
  | { kind: 'answer'; text: string; room: string | null; conversationId?: string }
  | { kind: 'identity'; text: string; room: string | null; conversationId?: string }
  | { kind: 'crisis' | 'refused' | 'screened'; text: string; conversationId?: string }
  | { kind: 'error'; problem: string; retryable: boolean }
  | { kind: 'cancelled' }
  | { kind: 'local' };

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const TIMEOUT_MS = 30_000;

interface RuntimeConfig {
  __RAVANPLUS_CHAT_API__?: string;
}

/** The Worker's public address: the build's value, or a runtime override. */
export const chatApiUrl: string = resolveChatEndpoint(
  (typeof window !== 'undefined' ? (window as unknown as RuntimeConfig).__RAVANPLUS_CHAT_API__ : '') ??
    import.meta.env?.VITE_CHAT_API_URL ??
    '',
);

/**
 * The Worker's chat address, whatever an environment wrote down.
 *
 * The Worker answers `POST /chat` and nothing else: an origin-only address
 * (`https://ravanplus-chat.hrshahravi.workers.dev`) was accepted as configured,
 * the site posted to `/`, and the Worker answered 404 «No such endpoint.» to
 * every real message. The deployed build did exactly that: all mocked tests
 * passed because they answered a fake URL, while every visitor's message came
 * back as a failure. An origin-only address is now turned into `/chat` here,
 * and `deploy.yml` writes the full `/chat` address as well.
 */
export function resolveChatEndpoint(raw: string): string {
  const value = raw.trim();
  if (!/^https:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.pathname === '/' || url.pathname === '') url.pathname = '/chat';
    return url.toString();
  } catch {
    return value;
  }
}

/** False when the site has no chat API, which is when the local engine is used. */
export function hasLiveChat(): boolean {
  return isLiveAddress(chatApiUrl);
}

function isLiveAddress(address: string): boolean {
  return /^https:\/\/[a-z0-9.-]/i.test(address);
}

const PROBLEMS = {
  rateLimited: {
    fa: 'پیام‌های پشت‌سرهم زیاد بود. یک دقیقه صبر کنید و دوباره تلاش کنید.',
    en: 'Too many messages just now. Please wait a minute and try again.',
  },
  unavailable: {
    fa: 'سرویس هوش مصنوعی در این لحظه در دسترس نیست. این پاسخ از مدل نیست.',
    en: 'The AI service is unavailable right now. This is not an AI answer.',
  },
  status: {
    fa: 'سرویس هوش مصنوعی پاسخ نامعتبر داد. این پاسخ از مدل نیست.',
    en: 'The AI service answered with an error. This is not an AI answer.',
  },
  empty: {
    fa: 'پاسخ خالی از سرویس رسید. این پاسخ از مدل نیست.',
    en: 'The AI service answered with nothing usable. This is not an AI answer.',
  },
  unreachable: {
    fa: 'ارتباط با سرویس هوش مصنوعی برقرار نشد. این پاسخ از مدل نیست.',
    en: 'The AI service could not be reached. This is not an AI answer.',
  },
  shape: {
    fa: 'پاسخ سرویس قابل خواندن نبود. این پاسخ از مدل نیست.',
    en: 'The AI service answered in an unexpected shape.',
  },
  tooLong: {
    fa: 'پیام فرستاده نشد: یا بیش از حد بلند است یا فقط اطلاعات شناسایی داشت که حذف شد. آن را کوتاه‌تر و بدون شماره تلفن یا نشانی بنویسید.',
    en: 'The message was not sent: it was either too long or held only identifying details that were removed. Make it shorter and leave out phone numbers or addresses.',
  },
} as const;

const problem = (key: keyof typeof PROBLEMS, fa: boolean): string =>
  fa ? PROBLEMS[key].fa : PROBLEMS[key].en;

function outcomeFromPayload(
  body: Record<string, unknown>,
  fa: boolean,
  streamedText = '',
): ChatOutcome {
  const text = typeof body.text === 'string' && body.text.trim() ? body.text : streamedText;
  if (!text.trim()) {
    return { kind: 'error', problem: problem('empty', fa), retryable: true };
  }
  const conversationId =
    typeof body.conversationId === 'string' && body.conversationId ? body.conversationId : null;
  if (body.kind === 'answer') {
    return {
      kind: 'answer',
      text,
      room: typeof body.room === 'string' ? body.room : null,
      ...(conversationId ? { conversationId } : {}),
    };
  }
  if (body.kind === 'identity') {
    return {
      kind: 'identity',
      text,
      room: typeof body.room === 'string' ? body.room : null,
      ...(conversationId ? { conversationId } : {}),
    };
  }
  if (body.kind === 'crisis' || body.kind === 'refused' || body.kind === 'screened') {
    return { kind: body.kind, text, ...(conversationId ? { conversationId } : {}) };
  }
  return { kind: 'error', problem: problem('shape', fa), retryable: true };
}

export async function sendChatMessage(options: {
  message: string;
  lang: 'fa' | 'en';
  room?: string | null;
  history?: ChatTurn[];
  /** The anonymous conversation this message continues, when there is one. */
  conversationId?: string | null;
  /** The Academy companion uses its own educational prompt on the same gateway. */
  surface?: 'companion' | 'academy';
  mode?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  /** An address for this call alone, for tests and for a runtime override. */
  endpoint?: string;
  /** Aborts an in-flight request when the visitor cancels or leaves the page. */
  signal?: AbortSignal;
  /** Streaming deltas; when omitted the request is still streamed but only the final answer is returned. */
  onDelta?: (delta: string) => void;
  /** A safety replacement (diagnosis filter) replaces the streamed text. */
  onReplace?: (text: string) => void;
  /** Set false to ask the Worker for a single JSON answer instead of SSE. */
  stream?: boolean;
}): Promise<ChatOutcome> {
  const fa = options.lang === 'fa';
  const endpoint =
    options.endpoint !== undefined ? resolveChatEndpoint(options.endpoint) : chatApiUrl;
  if (!isLiveAddress(endpoint)) return { kind: 'local' };
  const fetcher = options.fetcher ?? fetch;
  const url = endpoint;
  const controller = new AbortController();
  let timedOut = false;
  let cancelled = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? TIMEOUT_MS);
  const onExternalAbort = () => {
    cancelled = true;
    controller.abort();
  };
  if (options.signal) {
    if (options.signal.aborted) onExternalAbort();
    else options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const cleanup = () => {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  };

  try {
    const response = await fetcher(url, {
      method: 'POST',
      // The anonymous session cookie travels with the message (cross-origin).
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        accept: options.stream === false ? 'application/json' : 'text/event-stream, application/json',
      },
      body: JSON.stringify({
        message: options.message,
        lang: options.lang,
        room: options.room ?? null,
        history: (options.history ?? []).slice(-6),
        ...(options.surface ? { surface: options.surface } : {}),
        ...(options.mode ? { mode: options.mode } : {}),
        ...(options.stream === false ? { stream: false } : { stream: true }),
        ...(options.conversationId ? { conversationId: options.conversationId } : {}),
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { kind: 'error', problem: problem('rateLimited', fa), retryable: true };
    }
    if (response.status === 503) {
      return { kind: 'error', problem: problem('unavailable', fa), retryable: true };
    }
    /*
     * 422 (longer than the Worker's 1500 characters, or nothing left after
     * identifying details were removed) and 413 (over 8 KB) cannot succeed on a
     * retry of the same words: the visitor is told to shorten the message.
     */
    if (response.status === 422 || response.status === 413) {
      return { kind: 'error', problem: problem('tooLong', fa), retryable: false };
    }
    if (!response.ok) {
      return { kind: 'error', problem: problem('status', fa), retryable: response.status >= 500 };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('text/event-stream') && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let streamed = '';
      const streamState: {
        final: Record<string, unknown> | null;
        error: Record<string, unknown> | null;
      } = { final: null, error: null };

      const handleLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') return;
        let event: unknown;
        try {
          event = JSON.parse(data);
        } catch {
          return;
        }
        if (!event || typeof event !== 'object') return;
        const record = event as Record<string, unknown>;
        if (record.type === 'delta' && typeof record.text === 'string') {
          streamed += record.text;
          options.onDelta?.(record.text);
          return;
        }
        if (record.type === 'replace' && typeof record.text === 'string') {
          streamed = record.text;
          options.onReplace?.(record.text);
          return;
        }
        if (record.type === 'message' || record.type === 'done') {
          streamState.final = record;
          if (typeof record.text === 'string' && record.type === 'done') streamed = record.text;
          return;
        }
        if (record.type === 'error') {
          streamState.error = record;
        }
      };

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          handleLine(line);
          newline = buffer.indexOf('\n');
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);

      if (cancelled) return { kind: 'cancelled' };
      const errorPayload = streamState.error;
      if (errorPayload) {
        const retryable = errorPayload.kind === 'unavailable';
        return { kind: 'error', problem: problem(retryable ? 'unavailable' : 'status', fa), retryable };
      }
      const finalPayload = streamState.final;
      if (finalPayload) return outcomeFromPayload(finalPayload, fa, streamed);
      if (streamed.trim()) {
        return { kind: 'answer', text: streamed.trim(), room: options.room ?? null };
      }
      return { kind: 'error', problem: problem('empty', fa), retryable: true };
    }

    let body: Record<string, unknown>;
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      return { kind: 'error', problem: problem('shape', fa), retryable: true };
    }
    return outcomeFromPayload(body, fa);
  } catch {
    if (cancelled) return { kind: 'cancelled' };
    if (timedOut) return { kind: 'error', problem: problem('unreachable', fa), retryable: true };
    return { kind: 'error', problem: problem('unreachable', fa), retryable: true };
  } finally {
    cleanup();
  }
}

/** The eight room ids the API accepts, as the Worker validates them. */
export const CHAT_ROOM_IDS = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
] as const;
