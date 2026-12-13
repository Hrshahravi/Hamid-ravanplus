/*
 * What a provider's own terms permit, checked in code rather than in prose.
 *
 * Google's Gemini API Additional Terms (effective 23 March 2026) put three limits
 * on a service like this one, and they are not preferences:
 *
 * - Age: "You must be 18 years of age or older to use the APIs. You also will
 *   not use the Services as part of a website, application, or other service …
 *   that is directed towards or is likely to be accessed by individuals under the
 *   age of 18."
 * - Unpaid quota: "Do not submit sensitive, confidential, or personal
 *   information to the Unpaid Services." Human reviewers may read the input and
 *   the output of unpaid requests.
 * - Clinical use: the Services "may not be used … in clinical practice, to
 *   provide medical advice".
 *
 * RavanPlus lists a child and adolescent room and a child and adolescent area of
 * expertise, so it is likely to be accessed by under-18s. That means the age
 * clause refuses Gemini for this app unless access really is adult-only, and the
 * unpaid clause refuses it for anything a real person writes unless the project
 * is a paid one. The decision is made here, by a function with a test, instead of
 * being hoped for in a comment.
 *
 * The companion never gives clinical advice, so the clinical clause is satisfied
 * by the behaviour rules in `companion.ts` and is not a configuration switch.
 */
import type { Provider } from './companion.ts';

export type PolicyClause = 'age' | 'unpaid-data';

export type PolicyDecision =
  | { allowed: true }
  | { allowed: false; clause: PolicyClause; reason: string };

/** The facts about *this deployment* that a provider's terms depend on. */
export interface UseFacts {
  provider: Provider;
  /** True when the Gemini project is attached to an active billing account. */
  paidProject: boolean;
  /** True when the app is, or is likely to be, accessed by someone under 18. */
  accessibleToMinors: boolean;
}

/**
 * Reads those facts from the environment.
 *
 * Both default to the safe answer: a project is treated as unpaid, and the app as
 * reachable by minors, until the operator states otherwise. That means a missing
 * variable holds Gemini back instead of silently allowing it.
 */
export function readUseFacts(
  env: Record<string, string | undefined>,
  provider: Provider,
): UseFacts {
  return {
    provider,
    paidProject: env.GEMINI_PAID_PROJECT === 'true',
    accessibleToMinors: env.APP_ACCESSIBLE_TO_MINORS !== 'false',
  };
}

export const AGE_REASON =
  'Gemini’s terms refuse an app that is likely to be accessed by anyone under 18, and RavanPlus lists a child and adolescent room. Gemini answers are held back; the local engine answers instead.';
export const UNPAID_REASON =
  'Gemini’s terms forbid sending sensitive or personal information to unpaid quota, whose input and output human reviewers may read. Gemini answers are held back until the project is a paid one; the local engine answers instead.';

export function policyForUse(facts: UseFacts): PolicyDecision {
  // Another provider brings its own terms; this policy only speaks for Gemini.
  // Cloudflare's Service-Specific Terms (read 2026-12-14) state no mental-health
  // or minors clause for Workers AI, so the app's own guardrails are what apply;
  // a lawyer's review is still listed as a blocker before production use.
  if (facts.provider !== 'gemini') return { allowed: true };
  if (facts.accessibleToMinors) return { allowed: false, clause: 'age', reason: AGE_REASON };
  if (!facts.paidProject) {
    return { allowed: false, clause: 'unpaid-data', reason: UNPAID_REASON };
  }
  return { allowed: true };
}
