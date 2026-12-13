import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AGE_REASON, UNPAID_REASON, policyForUse, readUseFacts } from './providerPolicy';

/*
 * A provider's own terms, as a decision a test can check.
 *
 * Gemini's additional terms refuse an app likely to be reached by under-18s, and
 * refuse sending sensitive or personal information to unpaid quota. RavanPlus has
 * a child and adolescent room, so the first limit applies to this app until
 * access really is adult-only; the second applies until the project is paid.
 */

test('another provider is not judged by Gemini’s terms', () => {
  assert.deepEqual(
    policyForUse({ provider: 'groq', paidProject: false, accessibleToMinors: true }),
    { allowed: true },
  );
  assert.deepEqual(
    policyForUse({ provider: 'openai-compatible', paidProject: false, accessibleToMinors: true }),
    { allowed: true },
  );
});

test('the age clause refuses Gemini while the app is likely to reach minors', () => {
  const decision = policyForUse({
    provider: 'gemini',
    paidProject: true,
    accessibleToMinors: true,
  });
  assert.equal(decision.allowed, false);
  if (!decision.allowed) {
    assert.equal(decision.clause, 'age');
    assert.equal(decision.reason, AGE_REASON);
    assert.match(decision.reason, /under 18/);
  }
});

test('the unpaid clause refuses Gemini for anything a real person writes', () => {
  const decision = policyForUse({
    provider: 'gemini',
    paidProject: false,
    accessibleToMinors: false,
  });
  assert.equal(decision.allowed, false);
  if (!decision.allowed) {
    assert.equal(decision.clause, 'unpaid-data');
    assert.equal(decision.reason, UNPAID_REASON);
    assert.match(decision.reason, /unpaid/);
  }
});

test('an adult-only paid project is allowed', () => {
  assert.deepEqual(
    policyForUse({ provider: 'gemini', paidProject: true, accessibleToMinors: false }),
    { allowed: true },
  );
});

test('a missing variable is the safe answer, not a silent permission', () => {
  const defaults = readUseFacts({}, 'gemini');
  assert.equal(defaults.paidProject, false);
  assert.equal(defaults.accessibleToMinors, true);
  assert.equal(policyForUse(defaults).allowed, false);

  const stated = readUseFacts(
    { GEMINI_PAID_PROJECT: 'true', APP_ACCESSIBLE_TO_MINORS: 'false' },
    'gemini',
  );
  assert.deepEqual(stated, {
    provider: 'gemini',
    paidProject: true,
    accessibleToMinors: false,
  });
  assert.equal(policyForUse(stated).allowed, true);

  // Anything other than the exact word "false" keeps the safe reading.
  assert.equal(readUseFacts({ APP_ACCESSIBLE_TO_MINORS: 'no' }, 'gemini').accessibleToMinors, true);
});


test('Cloudflare is not held back by Gemini’s clauses', () => {
  // Workers AI's service-specific terms state no mental-health or minors clause
  // that was located; the app's own guardrails are what apply. A lawyer's review
  // is still a blocker before production use.
  assert.deepEqual(
    policyForUse({ provider: 'cloudflare', paidProject: false, accessibleToMinors: true }),
    { allowed: true },
  );
});
