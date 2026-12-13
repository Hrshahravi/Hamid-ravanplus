/*
 * The browser's only way to a real model answer.
 *
 * The Worker URL is a public address, not a secret, so it is read from the build
 * (`VITE_CHAT_API_URL`). When it is absent, the caller is told so — the local
 * engine is used only when it says `local`, never to cover a failed request.
 *
 * A failure is a failure: a 429, a 5xx, a timeout or an unreadable body returns
 * `error` with a sentence a person can read, and the UI shows it as a failure
 * rather than as an answer.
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

/** The Worker's public address, from the site's build. */
export const chatApiUrl: string = (import.meta.env?.VITE_CHAT_API_URL ?? '').trim();

/** False when the site was built without a chat API, which is the case today. */
export function hasLiveChat(): boolean {
  return /^https:\/\/[a-z0-9.-]/i.test(chatApiUrl);
}

export async function sendChatMessage(options: {
  message: string;
  lang: 'fa' | 'en';
  room?: string | null;
  history?: ChatTurn[];
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<ChatOutcome> {
  if (!hasLiveChat()) return { kind: 'local' };
  const fetcher = options.fetcher ?? fetch;
  const url = options.room ? `${chatApiUrl}/chat?room=${encodeURIComponent(options.room)}` : `${chatApiUrl}/chat`;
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
      return { kind: 'error', problem: 'Too many messages just now. Please wait a minute and try again.', retryable: true };
    }
    if (response.status === 503) {
      return { kind: 'error', problem: 'The AI service is unavailable right now. This is not an AI answer.', retryable: true };
    }
    if (!response.ok) {
      return { kind: 'error', problem: `The AI service answered ${response.status}.`, retryable: response.status >= 500 };
    }

    const body = (await response.json()) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim()) {
      return { kind: 'error', problem: 'The AI service answered with nothing usable.', retryable: true };
    }
    if (body.kind === 'answer') {
      return { kind: 'answer', text, room: typeof body.room === 'string' ? body.room : null };
    }
    if (body.kind === 'crisis' || body.kind === 'refused' || body.kind === 'screened') {
      return { kind: body.kind, text };
    }
    return { kind: 'error', problem: 'The AI service answered in an unexpected shape.', retryable: true };
  } catch {
    return { kind: 'error', problem: 'The AI service could not be reached. This is not an AI answer.', retryable: true };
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
