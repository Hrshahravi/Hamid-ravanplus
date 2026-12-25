/*
 * RavanPlus Central AI Gateway.
 *
 * From this point on, every AI feature in the project talks to one gateway:
 *
 *   Base URL: https://aigameria.com/v1
 *   Endpoint: /chat/completions
 *   Default model: petros-auto
 *   Format: OpenAI-compatible Chat Completions
 *
 * The API key is a backend secret only: it is read from the environment
 * (`AIGAMERIA_API_KEY`), travels only in the Authorization header, and is never
 * put in a prompt, a response, a log line or frontend code.
 *
 * The gateway is configurable from backend settings only:
 *   AIGAMERIA_BASE_URL  overrides the https base URL (optional)
 *   AIGAMERIA_MODEL     overrides the default model (`petros-auto`)
 *
 * The caller chooses the room system prompt, conversation history and limits;
 * this module handles the transport: UTF-8/Persian text, JSON or SSE streaming,
 * timeouts, bounded retries, 429 Retry-After, usage extraction and safe error
 * diagnostics (field names only, never message content or credentials).
 */

export const AI_GATEWAY_BASE_URL = 'https://aigameria.com/v1';
export const AI_GATEWAY_DEFAULT_MODEL = 'petros-auto';
export const AI_GATEWAY_PATH = '/chat/completions';

export type Provider = 'aigameria';

export interface ModelConfig {
  provider: Provider;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface GatewayEnv {
  AIGAMERIA_API_KEY?: string;
  AIGAMERIA_BASE_URL?: string;
  AIGAMERIA_MODEL?: string;
}

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Usage {
  input?: number;
  output?: number;
}

export interface GatewayCallOptions {
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  /** Extra attempts after a network failure or a 5xx; 0 disables the retry. */
  retries?: number;
  fetcher?: typeof fetch;
}

export type GatewayCallResult =
  | { ok: true; text: string; model: string; usage?: Usage }
  | { ok: false; problem: string; status?: number; retryAfterMs?: number; missingConfig?: boolean };

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Reads the central gateway configuration from backend environment variables.
 * Returns null (never throws) when the key is missing or the base URL is not
 * https, so a missing secret degrades to the local engine instead of failing
 * the page.
 */
export function readGatewayConfig(env: GatewayEnv | Record<string, string | undefined>): ModelConfig | null {
  const values = env as Record<string, string | undefined>;
  const apiKey = (values.AIGAMERIA_API_KEY ?? '').trim();
  if (!apiKey) return null;
  const rawBase = (values.AIGAMERIA_BASE_URL ?? AI_GATEWAY_BASE_URL).trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(\/|$)/i.test(rawBase)) return null;
  const model = (values.AIGAMERIA_MODEL ?? AI_GATEWAY_DEFAULT_MODEL).trim();
  if (!model) return null;
  return { provider: 'aigameria', baseUrl: rawBase, model, apiKey };
}

/** The one address every AI request goes to. */
export function gatewayEndpoint(config: ModelConfig): string {
  return `${config.baseUrl}${AI_GATEWAY_PATH}`;
}

/** OpenAI-compatible request body; the model is configurable from backend settings. */
export function gatewayRequestBody(
  config: ModelConfig,
  messages: Message[],
  options: { maxTokens?: number; temperature?: number; stream?: boolean } = {},
): Record<string, unknown> {
  return {
    model: config.model,
    messages,
    max_tokens: options.maxTokens ?? 800,
    temperature: options.temperature ?? 0.6,
    ...(options.stream ? { stream: true, stream_options: { include_usage: true } } : {}),
  };
}

const textOfContent = (value: unknown): string | null => {
  if (typeof value === 'string') return value.trim() ? value : null;
  if (Array.isArray(value)) {
    const joined = value
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          const record = part as Record<string, unknown>;
          if (typeof record.text === 'string') return record.text;
        }
        return '';
      })
      .join(' ')
      .trim();
    return joined || null;
  }
  return null;
};

/** Reads assistant text from an OpenAI-compatible response (string or content parts). */
export function textFromResponse(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  if (record.error) return null;
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const choice = choices[0];
  if (!choice || typeof choice !== 'object') return null;
  const choiceRecord = choice as Record<string, unknown>;
  const message = choiceRecord.message;
  if (message && typeof message === 'object') {
    const fromMessage = textOfContent((message as Record<string, unknown>).content);
    if (fromMessage) return fromMessage;
  }
  const fromText = textOfContent(choiceRecord.text);
  if (fromText) return fromText;
  return null;
}

/** Reads one streaming delta (or a full message) from an SSE JSON chunk. */
export function deltaFromResponse(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const choice = choices[0];
  if (!choice || typeof choice !== 'object') return null;
  const choiceRecord = choice as Record<string, unknown>;
  const delta = choiceRecord.delta;
  if (delta && typeof delta === 'object') {
    const fromDelta = textOfContent((delta as Record<string, unknown>).content);
    if (fromDelta) return fromDelta;
  }
  return textFromResponse(body);
}

/** Token usage from an OpenAI-compatible response, numbers only. */
export function usageFromResponse(body: unknown): Usage | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const holder = record.usage;
  if (!holder || typeof holder !== 'object') return null;
  const usageRecord = holder as Record<string, unknown>;
  const input = usageRecord.prompt_tokens ?? usageRecord.input_tokens;
  const output = usageRecord.completion_tokens ?? usageRecord.output_tokens;
  const usage: Usage = {};
  if (typeof input === 'number') usage.input = input;
  if (typeof output === 'number') usage.output = output;
  return usage.input === undefined && usage.output === undefined ? null : usage;
}

/** Field names of a response, for a diagnostic line; never includes content or keys. */
export function responseShape(body: unknown): string {
  if (body === null) return 'nothing';
  if (typeof body !== 'object') return typeof body;
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record).slice(0, 6).sort().join(',');
  const choices = record.choices;
  if (!Array.isArray(choices)) return `top[${keys}] choices:${typeof choices}`;
  const first = choices[0];
  if (!first || typeof first !== 'object') return `top[${keys}] choices[0]:${typeof first}`;
  const firstRecord = first as Record<string, unknown>;
  const choiceKeys = Object.keys(firstRecord).slice(0, 6).sort().join(',');
  const message = firstRecord.message;
  const messageType = message && typeof message === 'object' ? typeof (message as Record<string, unknown>).content : typeof message;
  return `top[${keys}] choice[${choiceKeys}] message.content:${messageType}`;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const retryAfterMs = (response: Response): number | undefined => {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
};

/**
 * One non-streaming chat completion through the central gateway.
 * Never throws: every failure returns `{ ok: false, problem }` for a safe
 * fallback to the local engine. The key is only ever in the Authorization
 * header.
 */
export async function chatCompletion(
  config: ModelConfig | null,
  messages: Message[],
  options: GatewayCallOptions = {},
): Promise<GatewayCallResult> {
  if (!config) {
    return {
      ok: false,
      problem: 'The AI gateway is not configured on this deployment.',
      missingConfig: true,
    };
  }
  const fetcher = options.fetcher ?? fetch;
  const attempts = Math.max(1, Math.min(3, 1 + (options.retries ?? 1)));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let lastProblem = 'The AI gateway could not be reached.';

  try {
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (controller.signal.aborted) {
        return { ok: false, problem: 'The AI gateway took too long to answer.' };
      }
      let response: Response;
      try {
        response = await fetcher(gatewayEndpoint(config), {
          method: 'POST',
          headers: {
            'content-type': 'application/json; charset=utf-8',
            authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify(
            gatewayRequestBody(config, messages, {
              maxTokens: options.maxTokens,
              temperature: options.temperature,
            }),
          ),
          signal: controller.signal,
        });
      } catch {
        lastProblem = timedOut
          ? 'The AI gateway took too long to answer.'
          : 'The AI gateway could not be reached.';
        if (attempt < attempts && !timedOut) {
          await wait(250 * attempt);
          continue;
        }
        return { ok: false, problem: lastProblem };
      }

      if (response.status === 429) {
        const retry = retryAfterMs(response);
        return {
          ok: false,
          problem: 'The AI gateway is rate limiting this deployment.',
          status: 429,
          ...(retry ? { retryAfterMs: retry } : {}),
        };
      }
      if (response.status >= 500) {
        lastProblem = `The AI gateway answered ${response.status}.`;
        if (attempt < attempts) {
          await wait(250 * attempt);
          continue;
        }
        return { ok: false, problem: lastProblem, status: response.status };
      }
      if (!response.ok) {
        return {
          ok: false,
          problem: `The AI gateway answered ${response.status}.`,
          status: response.status,
        };
      }

      let parsed: unknown = null;
      let text: string | null = null;
      try {
        parsed = await response.json();
        text = textFromResponse(parsed);
      } catch {
        parsed = null;
        text = null;
      }
      if (typeof text !== 'string' || !text.trim()) {
        return {
          ok: false,
          problem: `The AI gateway answered with nothing usable (${responseShape(parsed)}).`,
        };
      }
      const usage = usageFromResponse(parsed) ?? undefined;
      return {
        ok: true,
        text: text.trim(),
        model: config.model,
        ...(usage ? { usage } : {}),
      };
    }
    return { ok: false, problem: lastProblem };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Streaming chat completion through the same gateway (SSE, `stream: true`).
 * UTF-8 chunks split mid-codepoint are decoded with a streaming TextDecoder, so
 * Persian text stays intact. Returns the complete text and calls `onDelta` for
 * every increment.
 */
export async function streamChatCompletion(
  config: ModelConfig | null,
  messages: Message[],
  options: GatewayCallOptions = {},
  onDelta: (delta: string) => void | Promise<void>,
): Promise<GatewayCallResult> {
  if (!config) {
    return {
      ok: false,
      problem: 'The AI gateway is not configured on this deployment.',
      missingConfig: true,
    };
  }
  const fetcher = options.fetcher ?? fetch;
  const attempts = Math.max(1, Math.min(3, 1 + (options.retries ?? 1)));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    let response: Response | null = null;
    let lastProblem = 'The AI gateway could not be reached.';
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (controller.signal.aborted) {
        return { ok: false, problem: 'The AI gateway took too long to answer.' };
      }
      try {
        response = await fetcher(gatewayEndpoint(config), {
          method: 'POST',
          headers: {
            'content-type': 'application/json; charset=utf-8',
            accept: 'text/event-stream',
            authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify(
            gatewayRequestBody(config, messages, {
              maxTokens: options.maxTokens,
              temperature: options.temperature,
              stream: true,
            }),
          ),
          signal: controller.signal,
        });
      } catch {
        response = null;
        lastProblem = timedOut
          ? 'The AI gateway took too long to answer.'
          : 'The AI gateway could not be reached.';
        if (attempt < attempts && !timedOut) {
          await wait(250 * attempt);
          continue;
        }
        return { ok: false, problem: lastProblem };
      }
      if (response.status >= 500 && attempt < attempts) {
        await wait(250 * attempt);
        response = null;
        continue;
      }
      break;
    }
    if (!response) {
      return { ok: false, problem: lastProblem };
    }

    if (response.status === 429) {
      const retry = retryAfterMs(response);
      return {
        ok: false,
        problem: 'The AI gateway is rate limiting this deployment.',
        status: 429,
        ...(retry ? { retryAfterMs: retry } : {}),
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        problem: `The AI gateway answered ${response.status}.`,
        status: response.status,
      };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      let parsed: unknown = null;
      try {
        parsed = await response.json();
      } catch {
        return { ok: false, problem: 'The AI gateway answered in an unexpected shape.' };
      }
      const text = textFromResponse(parsed);
      if (!text) return { ok: false, problem: 'The AI gateway answered with nothing usable.' };
      await onDelta(text);
      const usage = usageFromResponse(parsed) ?? undefined;
      return { ok: true, text, model: config.model, ...(usage ? { usage } : {}) };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let complete = '';
    let usage: Usage | undefined;

    const processLine = async (rawLine: string): Promise<void> => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      let chunk: unknown;
      try {
        chunk = JSON.parse(payload);
      } catch {
        return;
      }
      const chunkUsage = usageFromResponse(chunk);
      if (chunkUsage) usage = chunkUsage;
      const delta = deltaFromResponse(chunk);
      if (delta) {
        complete += delta;
        await onDelta(delta);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        await processLine(line);
        newline = buffer.indexOf('\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) await processLine(buffer);
    if (!complete.trim()) {
      return { ok: false, problem: 'The AI gateway answered with nothing usable.' };
    }
    return { ok: true, text: complete.trim(), model: config.model, ...(usage ? { usage } : {}) };
  } catch {
    return {
      ok: false,
      problem: timedOut
        ? 'The AI gateway took too long to answer.'
        : 'The AI gateway could not be reached.',
    };
  } finally {
    clearTimeout(timer);
  }
}
