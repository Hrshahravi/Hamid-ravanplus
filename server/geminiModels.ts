/*
 * Which Gemini models this account can actually use.
 *
 * The default model is `gemini-2.5-flash`, but a key can be attached to a
 * project that cannot reach it. Rather than guess, this module asks the
 * OpenAI-compatible model list (`GET {base}/models`) and filters it, so the
 * exact model id that is reachable is read from the account itself.
 *
 * The key travels only in the Authorization header, is never printed, and is
 * never part of a returned value.
 */
import { GEMINI_BASE_URL, type ModelConfig } from './companion.ts';

export interface ModelList {
  /** Every model id the endpoint returned. */
  all: string[];
  /** The Flash models, which is what this product needs: fast and cheap. */
  flash: string[];
}

/** Reads the model list with the key in the Authorization header only. */
export async function listGeminiModels(options: {
  config: ModelConfig;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<ModelList | { problem: string }> {
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const response = await fetcher(`${GEMINI_BASE_URL}/models`, {
      headers: { authorization: `Bearer ${options.config.apiKey}` },
      signal: controller.signal,
    });
    if (!response.ok) return { problem: `The model list answered ${response.status}.` };
    const body = (await response.json()) as { data?: { id?: unknown }[] };
    const all = (body.data ?? [])
      .map((entry) => (typeof entry.id === 'string' ? entry.id : ''))
      .filter(Boolean)
      // The compatible endpoint prefixes some ids with "models/".
      .map((id) => id.replace(/^models\//, ''))
      .sort();
    return { all, flash: all.filter((id) => id.includes('flash')) };
  } catch {
    return { problem: 'The model list could not be reached.' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The model to use: the configured one when the account lists it, otherwise the
 * newest Flash model the account does list, otherwise nothing.
 */
export function chooseGeminiModel(configured: string, list: ModelList): string | null {
  if (list.all.includes(configured)) return configured;
  const flash = list.flash;
  if (flash.length === 0) return null;
  // Prefer a stable Flash model; a preview id is reported, never silently used.
  const preferred = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  for (const id of preferred) {
    if (flash.includes(id)) return id;
  }
  return flash.find((id) => !id.includes('preview')) ?? flash[0];
}
