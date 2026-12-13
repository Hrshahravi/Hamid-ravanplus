/*
 * Which Workers AI models this account can actually run.
 *
 * The catalogue is read from Cloudflare itself, so no id is assumed. Two of the
 * ids in Cloudflare's own pricing list show why that matters: the Qwen3 page
 * carries a deprecation date of 2026-11-20, and `@cf/zai-org/glm-4.7-flash` may
 * or may not be reachable for a given account. The choice is made from the
 * account's list, and the evaluation report records the id that was used.
 *
 * The token travels only in the Authorization header, is never printed, and the
 * account id (which is not a credential) appears in the path — never a log line.
 */
import { CLOUDFLARE_BASE_URL, type ModelConfig } from './companion.ts';

export interface CloudflareModelList {
  /** Every model id the catalogue returned. */
  all: string[];
  /** The text-generation models among them, which is what this product needs. */
  textGeneration: string[];
}

/** Ids that are not a text-generation model, so a chat can never be sent to them. */
const NOT_TEXT =
  /whisper|embed|flux|resnet|distilbert|rerank|llama-guard|m2m100|indictrans|melotts|deepgram|aura|nova|smart-turn|moondream|clef|phonellm|bge-/i;

const namesOf = (result: unknown): string[] => {
  const list = Array.isArray(result) ? result : [];
  const ids = list.map((entry) => {
    if (!entry || typeof entry !== 'object') return '';
    const record = entry as Record<string, unknown>;
    if (typeof record.name === 'string') return record.name;
    if (typeof record.id === 'string') return record.id;
    return '';
  });
  return Array.from(new Set(ids.filter(Boolean))).sort();
};

export async function listCloudflareModels(options: {
  config: ModelConfig;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<CloudflareModelList | { problem: string }> {
  const fetcher = options.fetcher ?? fetch;
  const account = options.config.accountId ?? '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);

  try {
    // The search endpoint is the current one; the plain list is the fallback for
    // an account whose API surface predates it.
    for (const path of [
      `/accounts/${account}/ai/models/search?per_page=100`,
      `/accounts/${account}/ai/models`,
    ]) {
      const response = await fetcher(`${CLOUDFLARE_BASE_URL}${path}`, {
        headers: { authorization: `Bearer ${options.config.apiKey}` },
        signal: controller.signal,
      });
      if (response.status === 404) continue;
      if (!response.ok) return { problem: `The model catalogue answered ${response.status}.` };
      const body = (await response.json()) as { result?: unknown; success?: unknown };
      if (body.success === false) {
        return { problem: 'The model catalogue refused the request.' };
      }
      const all = namesOf(body.result);
      return { all, textGeneration: all.filter((id) => !NOT_TEXT.test(id)) };
    }
    return { problem: 'The model catalogue is not at either documented address.' };
  } catch {
    return { problem: 'The model catalogue could not be reached.' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The model to run, in a documented preference order.
 *
 * Each id below is a multilingual instruction model from Cloudflare's catalogue;
 * the first one the account can reach wins, and the configured id is kept when
 * the account lists it. Gemma 3 and Qwen are preferred over Llama 3.3 because
 * Meta documents Llama 3.3 for eight languages that do not include Persian.
 */
const PREFERENCE = [
  '@cf/google/gemma-3-12b-it',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/qwen/qwen3.8-27b',
  '@cf/qwen/qwen3-30b-a3b-fp8',
  '@cf/openai/gpt-oss-120b',
  '@cf/openai/gpt-oss-20b',
  '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];

export function chooseCloudflareModel(configured: string, list: CloudflareModelList): string | null {
  if (configured && list.all.includes(configured)) return configured;
  for (const id of PREFERENCE) {
    if (list.all.includes(id)) return id;
  }
  return list.textGeneration[0] ?? null;
}
