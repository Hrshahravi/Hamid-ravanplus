/*
 * RavanPlus Central AI Gateway — Petros AI API.
 *
 * From this point on, every AI feature in the project talks to one gateway:
 *
 *   Base URL: https://aipetros.xyz/v1 (also documented at https://aigameria.com/v1)
 *   Endpoint: /chat/completions
 *   Discovery: GET /v1/models
 *   Health:    GET /health on the gateway origin
 *   Default model: petros-auto
 *   Format: OpenAI-compatible Chat Completions
 *
 * The gateway is open by default and needs no API key. An optional Petros key
 * (`PETROS_API_KEY`) is a backend secret only: it travels only in the
 * Authorization header, and is never put in a prompt, a response, a log line or
 * frontend code.
 *
 * Backend settings only:
 *   PETROS_API_KEY   optional Bearer key (for a deployment configured in strict mode)
 *   PETROS_BASE_URL  overrides the https base URL (optional; default aipetros.xyz/v1)
 *   PETROS_MODEL     overrides the default model (`petros-auto`)
 *
 * The caller chooses the Noor identity prompt, room system prompt, conversation
 * history and limits; this module handles the transport: UTF-8/Persian text, JSON
 * or SSE streaming, timeouts, bounded retries, 429 Retry-After, cancellation,
 * model discovery, health checks, usage extraction and safe error diagnostics
 * (field names only, never message content or credentials).
 */

export const AI_GATEWAY_BASE_URL = 'https://aipetros.xyz/v1';
export const AI_GATEWAY_ALTERNATE_BASE_URL = 'https://aigameria.com/v1';
export const AI_GATEWAY_DEFAULT_MODEL = 'petros-auto';
export const AI_GATEWAY_PATH = '/chat/completions';
export const AI_GATEWAY_MODELS_PATH = '/models';

export type Provider = 'petros';

export interface ModelConfig {
  provider: Provider;
  baseUrl: string;
  model: string;
  /** Optional: the hosted Petros gateway is open by default. */
  apiKey: string;
}

export interface GatewayEnv {
  PETROS_API_KEY?: string;
  PETROS_BASE_URL?: string;
  PETROS_MODEL?: string;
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
  /** Aborts the request (for example when the visitor cancels or leaves the page). */
  signal?: AbortSignal;
}

export type GatewayCallResult =
  | { ok: true; text: string; model: string; usage?: Usage }
  | {
      ok: false;
      problem: string;
      status?: number;
      retryAfterMs?: number;
      missingConfig?: boolean;
      cancelled?: boolean;
    };

export type GatewayModelsResult =
  | { ok: true; models: string[] }
  | { ok: false; problem: string; status?: number; missingConfig?: boolean };

export interface GatewayHealthResult {
  ok: boolean;
  status?: number;
  service?: string;
  version?: string;
  problem?: string;
  missingConfig?: boolean;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DISCOVERY_TIMEOUT_MS = 8_000;

/**
 * Reads the central gateway configuration from backend environment variables.
 * The gateway is open by default, so a missing key is valid; only a malformed
 * or non-https base URL, or an empty model, makes the config unusable.
 */
export function readGatewayConfig(env: GatewayEnv | Record<string, string | undefined>): ModelConfig | null {
  const values = env as Record<string, string | undefined>;
  const apiKey = (values.PETROS_API_KEY ?? '').trim();
  const rawBase = (values.PETROS_BASE_URL ?? AI_GATEWAY_BASE_URL).trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(\/|$)/i.test(rawBase)) return null;
  const model = (values.PETROS_MODEL ?? AI_GATEWAY_DEFAULT_MODEL).trim();
  if (!model) return null;
  return { provider: 'petros', baseUrl: rawBase, model, apiKey };
}

/** The one chat-completions address every AI request goes to. */
export function gatewayEndpoint(config: ModelConfig): string {
  return `${config.baseUrl}${AI_GATEWAY_PATH}`;
}

/** The model-discovery address (GET /v1/models). */
export function gatewayModelsEndpoint(config: ModelConfig): string {
  return `${config.baseUrl}${AI_GATEWAY_MODELS_PATH}`;
}

/** The gateway health address (GET /health on the gateway origin). */
export function gatewayHealthEndpoint(config: ModelConfig): string {
  try {
    return `${new URL(config.baseUrl).origin}/health`;
  } catch {
    return '';
  }
}

/** Authorization is optional on Petros; send it only when a key is configured. */
function gatewayHeaders(config: ModelConfig, extra: Record<string, string> = {}): Record<string, string> {
  return {
    ...extra,
    ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
  };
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
 * Links an external abort signal (page cancel / client disconnect) to the
 * controller that owns the timeout, and returns the cleanup function.
 */
function linkAbort(
  controller: AbortController,
  signal: AbortSignal | undefined,
  onExternalAbort: () => void,
): () => void {
  if (!signal) return () => {};
  if (signal.aborted) {
    onExternalAbort();
    controller.abort();
    return () => {};
  }
  const listener = () => {
    onExternalAbort();
    controller.abort();
  };
  signal.addEventListener('abort', listener, { once: true });
  return () => signal.removeEventListener('abort', listener);
}

/**
 * One non-streaming chat completion through the central gateway.
 * Never throws: every failure returns `{ ok: false, problem }` for a safe
 * fallback to the local engine. An optional key is only ever in the
 * Authorization header.
 */
export async function chatCompletion(
  config: ModelConfig | null,
  messages: Message[],
  options: GatewayCallOptions = {},
): Promise<GatewayCallResult> {
  if (!config) {
    return {
      ok: false,
      problem: 'The Petros AI gateway is not configured on this deployment.',
      missingConfig: true,
    };
  }
  const fetcher = options.fetcher ?? fetch;
  const attempts = Math.max(1, Math.min(3, 1 + (options.retries ?? 1)));
  const controller = new AbortController();
  let timedOut = false;
  let cancelled = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const unlink = linkAbort(controller, options.signal, () => {
    cancelled = true;
  });
  let lastProblem = 'The Petros AI gateway could not be reached.';

  try {
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (cancelled) return { ok: false, problem: 'The request was cancelled.', cancelled: true };
      if (controller.signal.aborted) {
        return { ok: false, problem: 'The Petros AI gateway took too long to answer.' };
      }
      let response: Response;
      try {
        response = await fetcher(gatewayEndpoint(config), {
          method: 'POST',
          headers: gatewayHeaders(config, { 'content-type': 'application/json; charset=utf-8' }),
          body: JSON.stringify(
            gatewayRequestBody(config, messages, {
              maxTokens: options.maxTokens,
              temperature: options.temperature,
            }),
          ),
          signal: controller.signal,
        });
      } catch {
        if (cancelled) return { ok: false, problem: 'The request was cancelled.', cancelled: true };
        lastProblem = timedOut
          ? 'The Petros AI gateway took too long to answer.'
          : 'The Petros AI gateway could not be reached.';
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
          problem: 'The Petros AI gateway is rate limiting this deployment.',
          status: 429,
          ...(retry ? { retryAfterMs: retry } : {}),
        };
      }
      if (response.status >= 500) {
        lastProblem = `The Petros AI gateway answered ${response.status}.`;
        if (attempt < attempts) {
          await wait(250 * attempt);
          continue;
        }
        return { ok: false, problem: lastProblem, status: response.status };
      }
      if (!response.ok) {
        return {
          ok: false,
          problem: `The Petros AI gateway answered ${response.status}.`,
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
          problem: `The Petros AI gateway answered with nothing usable (${responseShape(parsed)}).`,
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
    unlink();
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
      problem: 'The Petros AI gateway is not configured on this deployment.',
      missingConfig: true,
    };
  }
  const fetcher = options.fetcher ?? fetch;
  const attempts = Math.max(1, Math.min(3, 1 + (options.retries ?? 1)));
  const controller = new AbortController();
  let timedOut = false;
  let cancelled = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const unlink = linkAbort(controller, options.signal, () => {
    cancelled = true;
  });

  try {
    let response: Response | null = null;
    let lastProblem = 'The Petros AI gateway could not be reached.';
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (cancelled) return { ok: false, problem: 'The request was cancelled.', cancelled: true };
      if (controller.signal.aborted) {
        return { ok: false, problem: 'The Petros AI gateway took too long to answer.' };
      }
      try {
        response = await fetcher(gatewayEndpoint(config), {
          method: 'POST',
          headers: gatewayHeaders(config, {
            'content-type': 'application/json; charset=utf-8',
            accept: 'text/event-stream',
          }),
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
        if (cancelled) return { ok: false, problem: 'The request was cancelled.', cancelled: true };
        response = null;
        lastProblem = timedOut
          ? 'The Petros AI gateway took too long to answer.'
          : 'The Petros AI gateway could not be reached.';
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
        problem: 'The Petros AI gateway is rate limiting this deployment.',
        status: 429,
        ...(retry ? { retryAfterMs: retry } : {}),
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        problem: `The Petros AI gateway answered ${response.status}.`,
        status: response.status,
      };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      let parsed: unknown = null;
      try {
        parsed = await response.json();
      } catch {
        return { ok: false, problem: 'The Petros AI gateway answered in an unexpected shape.' };
      }
      const text = textFromResponse(parsed);
      if (!text) return { ok: false, problem: 'The Petros AI gateway answered with nothing usable.' };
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

    try {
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
    } catch {
      if (cancelled) return { ok: false, problem: 'The request was cancelled.', cancelled: true };
      if (timedOut) return { ok: false, problem: 'The Petros AI gateway took too long to answer.' };
      return { ok: false, problem: 'The Petros AI gateway could not be reached.' };
    }
    if (!complete.trim()) {
      return { ok: false, problem: 'The Petros AI gateway answered with nothing usable.' };
    }
    return { ok: true, text: complete.trim(), model: config.model, ...(usage ? { usage } : {}) };
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

/**
 * GET /v1/models: discovers the models Petros actually advertises instead of
 * assuming a model name. Never throws.
 */
export async function listGatewayModels(
  config: ModelConfig | null,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<GatewayModelsResult> {
  if (!config) {
    return { ok: false, problem: 'The Petros AI gateway is not configured on this deployment.', missingConfig: true };
  }
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DISCOVERY_TIMEOUT_MS);
  try {
    const response = await fetcher(gatewayModelsEndpoint(config), {
      method: 'GET',
      headers: gatewayHeaders(config, { accept: 'application/json' }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        problem: `The Petros AI gateway answered ${response.status} for model discovery.`,
        status: response.status,
      };
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { ok: false, problem: 'The Petros AI gateway returned unreadable model discovery.' };
    }
    const data = body && typeof body === 'object' ? (body as Record<string, unknown>).data : null;
    if (!Array.isArray(data)) {
      return { ok: false, problem: 'The Petros AI gateway returned no model list.' };
    }
    const models = data
      .map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>).id : null))
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    if (models.length === 0) {
      return { ok: false, problem: 'The Petros AI gateway advertised no models.' };
    }
    return { ok: true, models };
  } catch {
    return { ok: false, problem: 'The Petros AI gateway could not be reached for model discovery.' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /health on the Petros gateway origin. Used for service health monitoring
 * without exposing any provider details or credentials. Never throws.
 */
export async function gatewayHealth(
  config: ModelConfig | null,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<GatewayHealthResult> {
  if (!config) {
    return { ok: false, problem: 'The Petros AI gateway is not configured on this deployment.', missingConfig: true };
  }
  const endpoint = gatewayHealthEndpoint(config);
  if (!endpoint) return { ok: false, problem: 'The Petros AI gateway address is not valid.' };
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DISCOVERY_TIMEOUT_MS);
  try {
    const response = await fetcher(endpoint, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        problem: `The Petros AI gateway health check answered ${response.status}.`,
      };
    }
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const healthy = record.status === 'ok' || record.status === 'healthy' || response.ok;
    if (!healthy) {
      return { ok: false, status: response.status, problem: 'The Petros AI gateway is not healthy.' };
    }
    return {
      ok: true,
      status: response.status,
      ...(typeof record.service === 'string' ? { service: record.service } : {}),
      ...(typeof record.version === 'string' ? { version: record.version } : {}),
    };
  } catch {
    return { ok: false, problem: 'The Petros AI gateway health check could not be reached.' };
  } finally {
    clearTimeout(timer);
  }
}
