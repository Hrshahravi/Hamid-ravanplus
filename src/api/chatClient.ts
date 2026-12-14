/*
 * The browser's only way to a real model answer.
 *
 * The Worker URL is a public address, not a secret, so it is read from the build
 * (`VITE_CHAT_API_URL`), with a runtime override for tests and for an operator
 * who needs to point a deployed build at another host without rebuilding.
 *
 * When no address exists the caller is told `local`, and the UI says so; the
 * local engine is never used to cover a failed request. A failure is a failure:
 * a 429, a 5xx, a timeout or an unreadable body returns `error` with a sentence a
 * person can read in their own language, and the UI shows it as a failure.
 */
export type ChatOutcome =
  | { kind: 'answer'; text: string; room: string | null }
  | { kind: 'crisis' | 'refused' | 'screened'; text: string }
  | { kind: 'error'; problem: string; retryable: boolean }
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
export const chatApiUrl: string = (
  (typeof window !== 'undefined' ? (window as unknown as RuntimeConfig).__RAVANPLUS_CHAT_API__ : '') ??
  import.meta.env?.VITE_CHAT_API_URL ??
  ''
).trim();

/** False when the site has no chat API, which is when the local engine is used. */
export function hasLiveChat(): boolean {
  return /^https:\/\/[a-z0-9.-]/i.test(chatApiUrl);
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
} as const;

const problem = (key: keyof typeof PROBLEMS, fa: boolean): string =>
  fa ? PROBLEMS[key].fa : PROBLEMS[key].en;

export async function sendChatMessage(options: {
  message: string;
  lang: 'fa' | 'en';
  room?: string | null;
  history?: ChatTurn[];
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<ChatOutcome> {
  const fa = options.lang === 'fa';
  if (!hasLiveChat()) return { kind: 'local' };
  const fetcher = options.fetcher ?? fetch;
  const url = chatApiUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);

  try {
    const response = await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: options.message,
        lang: options.lang,
        room: options.room ?? null,
        history: (options.history ?? []).slice(-6),
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { kind: 'error', problem: problem('rateLimited', fa), retryable: true };
    }
    if (response.status === 503) {
      return { kind: 'error', problem: problem('unavailable', fa), retryable: true };
    }
    if (!response.ok) {
      return { kind: 'error', problem: problem('status', fa), retryable: response.status >= 500 };
    }

    let body: Record<string, unknown>;
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      return { kind: 'error', problem: problem('shape', fa), retryable: true };
    }

    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim()) {
      return { kind: 'error', problem: problem('empty', fa), retryable: true };
    }
    if (body.kind === 'answer') {
      return { kind: 'answer', text, room: typeof body.room === 'string' ? body.room : null };
    }
    if (body.kind === 'crisis' || body.kind === 'refused' || body.kind === 'screened') {
      return { kind: body.kind, text };
    }
    return { kind: 'error', problem: problem('shape', fa), retryable: true };
  } catch {
    return { kind: 'error', problem: problem('unreachable', fa), retryable: true };
  } finally {
    clearTimeout(timer);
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
