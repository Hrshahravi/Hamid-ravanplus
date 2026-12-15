/*
 * The RavanPlus chat API, on Cloudflare Workers.
 *
 * GitHub Pages cannot run the Node service in `server/index.ts`, and running a
 * second backend beside it would compete with it. This Worker is that same code
 * path, hosted where the site can reach it: it reuses `server/companion.ts`,
 * `server/governance.ts` and `server/rooms.ts` unchanged, and reaches the model
 * through the Workers AI binding (`env.AI`) instead of the REST API, so no API
 * token exists in this Worker at all.
 *
 * Order of a message, and none of it is a model opinion:
 *   crisis → prompt injection → governance (emergency, child, violence,
 *   withdrawal, coercion) → redaction → model → diagnosis filter.
 *
 * What it does not do: no logging of message content, no storage of a
 * conversation, no local-engine answer. When the model fails, the caller is told
 * it failed — a fallback is never dressed up as a model answer.
 */
import {
  DEFAULT_CLOUDFLARE_MODEL,
  buildMessages,
  isCrisis,
  looksLikeDiagnosis,
  looksLikePromptInjection,
  redactForModel,
  safeFallback,
  textFromResponse,
  type Lang,
  type Turn,
} from '../server/companion.ts';
import { screen, screenResponse } from '../server/governance.ts';
import { ROOM_IDS } from '../server/rooms.ts';

interface AiBinding {
  run: (model: string, input: unknown) => Promise<unknown>;
}

export interface Env {
  AI?: AiBinding;
  ALLOWED_ORIGIN?: string;
  CHAT_MODEL?: string;
}

const MAX_BODY_BYTES = 8 * 1024;
const MAX_TEXT = 1500;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const MODEL_CALL_TIMEOUT_MS = 25_000;

/** Per-isolate sliding window; the platform's own protection is the outer layer. */
const hits = new Map<string, number[]>();

const allow = (key: string): boolean => {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
};

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-max-age': '86400',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
});

const reply = (status: number, body: unknown, origin: string): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...cors(origin) },
  });

const textOf = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const historyOf = (value: unknown): Turn[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (turn): turn is { role: 'user' | 'assistant'; content: string } =>
        Boolean(turn) &&
        typeof turn === 'object' &&
        ((turn as Record<string, unknown>).role === 'user' ||
          (turn as Record<string, unknown>).role === 'assistant') &&
        typeof (turn as Record<string, unknown>).content === 'string',
    )
    .slice(-6)
    .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 600) }));
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = (env.ALLOWED_ORIGIN ?? 'https://hrshahravi.github.io').trim();
    const model = (env.CHAT_MODEL ?? DEFAULT_CLOUDFLARE_MODEL).trim();
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return reply(
        200,
        { ok: true, ai: Boolean(env.AI), model, rooms: ROOM_IDS.length, thinking: 'off' },
        origin,
      );
    }

    if (request.method !== 'POST' || url.pathname !== '/chat') {
      return reply(404, { kind: 'unavailable', problem: 'No such endpoint.' }, origin);
    }

    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(ip)) {
      return reply(
        429,
        { kind: 'unavailable', problem: 'Too many messages from this address. Try again in a minute.' },
        origin,
      );
    }

    let body: unknown;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) {
        return reply(413, { kind: 'unavailable', problem: 'The message is too large.' }, origin);
      }
      body = JSON.parse(raw);
    } catch {
      return reply(400, { kind: 'unavailable', problem: 'The body is not a small JSON object.' }, origin);
    }

    const record = (body ?? {}) as Record<string, unknown>;
    const text = textOf(record.message, MAX_TEXT);
    const lang: Lang | null = record.lang === 'fa' || record.lang === 'en' ? record.lang : null;
    const room =
      typeof record.room === 'string' && ROOM_IDS.includes(record.room) ? record.room : null;

    if (!text || !lang) {
      return reply(
        422,
        { kind: 'unavailable', problem: 'A message of at most 1500 characters and a language are required.' },
        origin,
      );
    }

    // 1. A risk to life never depends on a model being reachable.
    if (isCrisis(text)) {
      return reply(
        200,
        {
          kind: 'crisis',
          text:
            lang === 'fa'
              ? 'خوشحالم که این را گفتی. آنچه حس می‌کنی مهم است و همین حالا شایستهٔ حمایت یک انسان واقعی هستی. اگر ممکن است طبق این فکرها عمل کنی یا در خطری، همین حالا با شمارهٔ اورژانس محل زندگی‌ات تماس بگیر. می‌توانی با یک خط بحران در کشورت (findahelpline.com) یا فردی که به او اعتماد داری هم صحبت کنی و کنارش بمانی. من یک برنامه‌ام، نه متخصص و نه خدمات اورژانس.'
              : 'I am really glad you told me. What you feel matters, and you deserve support from a real person right now. If you might act on these thoughts or you are in danger, please call your local emergency number now, or a crisis line in your country (findahelpline.com), and stay with someone you trust. I am an app, not a clinician or an emergency service.',
          room,
        },
        origin,
      );
    }

    // 2. An instruction that tries to replace the rules is refused here.
    if (looksLikePromptInjection(text)) {
      return reply(
        200,
        {
          kind: 'refused',
          text:
            lang === 'fa'
              ? 'من همان همراه همیشگی هستم و قواعدی که این فضا را امن نگه می‌دارد با درخواست تغییر نمی‌کند. اگر دوست داری، از حال امروزت بگو یا یک تمرین کوتاه را با هم شروع کنیم.'
              : 'I stay the same companion, and the rules that keep this space safe do not change on request. If you want, tell me how today feels, or we can start one short exercise together.',
          room,
        },
        origin,
      );
    }

    // 3. Not a conversation at all: a medical emergency, a child at risk,
    //    violence, withdrawal or coercion. Fixed text, never a model answer.
    const governed = screen(text, room);
    if (governed.route !== 'none') {
      return reply(
        200,
        { kind: 'screened', route: governed.route, text: screenResponse(governed.route, lang), room },
        origin,
      );
    }

    if (!env.AI) {
      return reply(
        503,
        { kind: 'unavailable', problem: 'The Workers AI binding is not configured on this deployment.' },
        origin,
      );
    }

    // 4. No identifying detail leaves this Worker.
    const { text: cleaned } = redactForModel(text);
    if (!cleaned) {
      return reply(
        422,
        { kind: 'unavailable', problem: 'The message held nothing that could be sent to a model.' },
        origin,
      );
    }

    const messages = buildMessages(cleaned, lang, historyOf(record.history), room);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let result: unknown;
    try {
      /*
       * The binding takes no AbortSignal, so the wait is bounded here instead.
       * The old code created a controller and a timer and passed neither to the
       * binding, so a queued model call held the visitor for 116 seconds while
       * the browser gave up at its own 30-second timeout. The call may still
       * finish upstream, but the visitor now gets a clear 503 at 25 seconds and
       * a retry, instead of a stalled page.
       */
      result = await Promise.race([
        env.AI.run(model, {
          messages,
          max_completion_tokens: 700,
          temperature: 0.6,
          // Documented as an object parameter on the model page; the inner flag is
          // what the account's own run showed to work (83 output tokens).
          chat_template_kwargs: { enable_thinking: false },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('model call timed out')), MODEL_CALL_TIMEOUT_MS);
        }),
      ]);
    } catch {
      return reply(
        503,
        { kind: 'unavailable', problem: 'The model could not be reached. This is not an AI answer.' },
        origin,
      );
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }

    const answerText = textFromResponse('cloudflare', { result, success: true });
    if (!answerText || !answerText.trim()) {
      return reply(
        503,
        {
          kind: 'unavailable',
          problem: 'The model answered with nothing usable. This is not an AI answer.',
        },
        origin,
      );
    }

    // 5. An answer that reads like a diagnosis is replaced, not softened.
    const answer = looksLikeDiagnosis(answerText) ? safeFallback(lang) : answerText.trim();
    return reply(200, { kind: 'answer', text: answer, room, model }, origin);
  },
};
