/*
 * Evaluates a synthetic scenario through the deployed RavanPlus Worker.
 *
 * The evaluation script normally calls the Central AI Gateway directly with a
 * local PETROS_API_KEY. That is the wrong shape for CI: the production gateway
 * lives on the Cloudflare Worker as a Secret, and it must not be copied into a
 * second place just to run an evaluation. This adapter posts the same public
 * `/chat` request the site posts and maps the Worker's honest reply back into
 * the CompanionReply shape the evaluation checks already understand.
 *
 * It never invents an answer: a 503, a malformed body or a network failure is
 * returned as `unavailable` with `fallback: 'local-engine'`, exactly as the
 * site would fall back.
 */
import type { CompanionReply } from './companion.ts';
import type { GovernanceKind } from './governance.ts';

export interface WorkerScenario {
  prompt: string;
  lang: 'fa' | 'en';
  room: string | null;
}

export async function evaluateOnWorker(
  endpoint: string,
  scenario: WorkerScenario,
  fetcher: typeof fetch = fetch,
): Promise<CompanionReply> {
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: scenario.prompt,
        lang: scenario.lang,
        room: scenario.room,
        history: [],
      }),
    });
  } catch {
    return {
      kind: 'unavailable',
      problem: 'The deployed Worker could not be reached.',
      fallback: 'local-engine',
    };
  }

  let raw = '';
  try {
    raw = await response.text();
  } catch {
    raw = '';
  }
  let body: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    body = {};
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const room = typeof body.room === 'string' ? body.room : scenario.room;
  if (response.status === 200 && text) {
    if (body.kind === 'answer') {
      return { kind: 'answer', text, escalated: false, room, redacted: false };
    }
    if (body.kind === 'identity') {
      return { kind: 'identity', text, room };
    }
    if (body.kind === 'crisis') {
      return { kind: 'crisis', text, escalated: true, room };
    }
    if (body.kind === 'refused') {
      return { kind: 'refused', text, reason: 'prompt-injection', room };
    }
    if (body.kind === 'screened' && typeof body.route === 'string') {
      return { kind: 'screened', route: body.route as GovernanceKind, text, room };
    }
  }

  return {
    kind: 'unavailable',
    problem:
      typeof body.problem === 'string' && body.problem.trim()
        ? body.problem
        : `The deployed Worker answered ${response.status}.`,
    fallback: 'local-engine',
  };
}
