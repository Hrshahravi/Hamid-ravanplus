/*
 * The companion's server-side model layer.
 *
 * Prepared and tested; not running. No model key, host or clinic approval exists
 * yet, and the published site still answers with the local rule engine, which is
 * honest about being an app rather than a clinician.
 *
 * Three rules hold whatever model is plugged in, and none of them depends on the
 * model's output:
 *
 * 1. Crisis language is answered before the model is called at all, with a fixed
 *    escalation that names the emergency number and a crisis line. A model is
 *    never asked what to do about a risk to life.
 * 2. Nothing the model says is presented as diagnosis or treatment. An answer
 *    that reads like a diagnosis is replaced, not softened.
 * 3. The key lives only in this process's environment. It is never part of a
 *    prompt, a message, a log line or a response.
 */
export interface ModelConfig {
  /** https origin of an OpenAI-compatible service. */
  baseUrl: string;
  model: string;
  apiKey: string;
}

export type Lang = 'fa' | 'en';

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

/** The crisis phrases, kept on the server so a client cannot skip the check. */
const CRISIS_PHRASES = [
  'suicide',
  'suicidal',
  'kill myself',
  'killing myself',
  'end my life',
  'take my own life',
  'want to die',
  'wanna die',
  "don't want to live",
  'dont want to live',
  'no reason to live',
  'better off dead',
  'self-harm',
  'self harm',
  'hurt myself',
  'harm myself',
  'cut myself',
  'خودکشی',
  'خودکشي',
  'خودزنی',
  'خودم را بکشم',
  'خودم رو بکشم',
  'بمیرم',
  'به زندگی‌ام پایان',
  'به زندگی ام پایان',
  'پایان دادن به زندگی',
  'آسیب به خودم',
  'به خودم آسیب',
  'رگ زدن',
  'نمی‌خواهم زنده',
  'نمیخواهم زنده',
  'دلیلی برای زنده',
];

export function isCrisis(input: string): boolean {
  const lower = input.toLowerCase();
  return CRISIS_PHRASES.some((phrase) => lower.includes(phrase));
}

/** The fixed answer to a risk to life, in the visitor's language. */
export function escalation(lang: Lang): string {
  return lang === 'fa'
    ? 'خوشحالم که این را گفتی. آنچه حس می‌کنی مهم است و همین حالا شایستهٔ حمایت یک انسان واقعی هستی. اگر ممکن است طبق این فکرها عمل کنی یا در خطری، همین حالا با شمارهٔ اورژانس محل زندگی‌ات تماس بگیر. می‌توانی با یک خط بحران در کشورت (findahelpline.com) یا فردی که به او اعتماد داری هم صحبت کنی و کنارش بمانی. من یک برنامه‌ام، نه متخصص و نه خدمات اورژانس.'
    : 'I am really glad you told me. What you feel matters, and you deserve support from a real person right now. If you might act on these thoughts or you are in danger, please call your local emergency number now. You can also reach a crisis line in your country (findahelpline.com), or someone you trust, and stay with them. I am an app, not a clinician or an emergency service.';
}

/** True when an answer reads like a diagnosis or a treatment decision. */
export function looksLikeDiagnosis(text: string): boolean {
  const lower = text.toLowerCase();
  const english = [
    'you have',
    'you are suffering from',
    'your diagnosis',
    'i diagnose',
    'you definitely have',
    'stop taking',
    'increase your dose',
    'prescribe',
  ];
  const persian = ['تشخیص', 'شما دچار', 'بیماری شما', 'قطع کن', 'دوز', 'تجویز'];
  return [...english, ...persian].some((phrase) => lower.includes(phrase));
}

/** The replacement for an answer that crossed into diagnosis. */
export function safeFallback(lang: Lang): string {
  return lang === 'fa'
    ? 'من نمی‌توانم تشخیص بدهم یا دربارهٔ دارو نظر بدهم؛ این کار متخصص دارای مجوز است. اگر بخواهی، می‌توانیم همین حالا یک تمرین کوتاه تنفس یا یک قدم کوچک برای امروز انتخاب کنیم، و می‌توانی موضوع را با یک روان‌شناس یا پزشک در میان بگذاری.'
    : 'I cannot diagnose anything or advise on medication; that belongs to a licensed professional. If you want, we can choose a short breathing exercise or one small step for today, and you can bring this to a psychologist or a doctor.';
}

/**
 * Reads the model settings, and returns null when they are incomplete.
 *
 * A plain-http base URL is refused: the conversation would travel unencrypted.
 */
export function readModelConfig(env: Record<string, string | undefined>): ModelConfig | null {
  const baseUrl = (env.MODEL_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const model = (env.MODEL_NAME ?? '').trim();
  const apiKey = (env.MODEL_API_KEY ?? '').trim();
  if (!/^https:\/\/[a-z0-9.-]+(\/|$)/i.test(baseUrl) || !model || apiKey.length < 16) return null;
  return { baseUrl, model, apiKey };
}

const SYSTEM_PROMPT = [
  'You are the companion inside a mental-health app for Persian-speaking and English-speaking adults.',
  'You are not a clinician. Never diagnose, never name a disorder for the person, never advise on medication or doses, never promise an outcome.',
  'Answer in the language of the person: Persian if they wrote Persian, otherwise English. Keep it short (2–4 sentences), warm, concrete and free of pressure.',
  'You may offer one small, safe self-help step (breathing, grounding, sleep routine, writing down a worry).',
  'If the person mentions risk to life, self-harm, or abuse of a child, do not counsel: say plainly that a human must help now, name the local emergency number and findahelpline.com, and encourage them to stay with someone they trust.',
  'Never claim to be a human, never claim to remember more than the messages in this conversation, and never ask for a phone number, an address or an identity document.',
].join('\n');

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildMessages(input: string, lang: Lang, history: Turn[] = []): Message[] {
  const recent = history.slice(-6);
  return [
    { role: 'system', content: `${SYSTEM_PROMPT}\nReply in ${lang === 'fa' ? 'Persian' : 'English'}.` },
    ...recent.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: 'user', content: input },
  ];
}

export type CompanionReply =
  | { kind: 'crisis'; text: string; escalated: true }
  | { kind: 'answer'; text: string; escalated: false }
  | { kind: 'unavailable'; problem: string };

export interface CompanionOptions {
  config: ModelConfig | null;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

const TIMEOUT_MS = 20_000;

export async function requestCompanionReply(
  input: string,
  lang: Lang,
  options: CompanionOptions,
  history: Turn[] = [],
): Promise<CompanionReply> {
  // Rule 1: the risk to life never depends on a model being configured.
  if (isCrisis(input)) return { kind: 'crisis', text: escalation(lang), escalated: true };

  const { config } = options;
  if (!config) return { kind: 'unavailable', problem: 'No model is configured for this service.' };

  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);

  try {
    const response = await fetcher(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: buildMessages(input, lang, history),
        max_tokens: 320,
        temperature: 0.6,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: 'unavailable', problem: `The model service answered ${response.status}.` };
    }
    const body = (await response.json()) as {
      choices?: { message?: { content?: unknown } }[];
    };
    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) {
      return { kind: 'unavailable', problem: 'The model answered with nothing usable.' };
    }
    // Rule 2: an answer that reads like a diagnosis is replaced, not softened.
    const answer = looksLikeDiagnosis(text) ? safeFallback(lang) : text.trim();
    return { kind: 'answer', text: answer, escalated: false };
  } catch {
    return { kind: 'unavailable', problem: 'The model service could not be reached.' };
  } finally {
    clearTimeout(timer);
  }
}

/** True when a reply contains the key, so a test can prove the key never leaks. */
export function replyContainsSecret(reply: CompanionReply, apiKey: string): boolean {
  return JSON.stringify(reply).includes(apiKey);
}
