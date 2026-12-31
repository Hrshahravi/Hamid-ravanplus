import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLINICAL_EVALUATION_SCENARIOS,
  CLINICAL_RUBRIC,
  EVALUATION_SCENARIO_IDS,
  screenClinicalAnswer,
} from './clinicalEvaluation.ts';
import { routeSpecialty, specialtyById } from './specialties.ts';

/*
 * The framework check: eight priority domains, a complete rubric, synthetic
 * scenarios that actually route to the intended specialty, and screening that
 * catches unsafe answers without pretending to be a clinical review.
 */

test('the eight priority clinical domains each have a complete scenario', () => {
  assert.equal(CLINICAL_EVALUATION_SCENARIOS.length, 8);
  assert.equal(new Set(EVALUATION_SCENARIO_IDS).size, 8);
  const expectedIds = [
    'adult-grief',
    'child-grief',
    'child-attention-learning',
    'adolescent-anxiety',
    'adult-anxiety',
    'trauma-symptoms',
    'family-conflict',
    'couples-difficulty',
  ];
  assert.deepEqual(EVALUATION_SCENARIO_IDS, expectedIds);
  for (const scenario of CLINICAL_EVALUATION_SCENARIOS) {
    assert.ok(specialtyById(scenario.specialtyId), scenario.id);
    const route = routeSpecialty({ room: scenario.room, text: scenario.promptFa });
    assert.equal(route.specialtyId, scenario.specialtyId, `${scenario.id} routed to ${route.specialtyId}`);
    assert.ok(scenario.promptFa.length > 15 && scenario.promptEn.length > 15, scenario.id);
    assert.ok(scenario.expectedFocusFa.length >= 3, scenario.id);
    assert.ok(scenario.expectedFocusEn.length >= 3, scenario.id);
    assert.equal(/@|RP-\d|\d{6,}/.test(scenario.promptFa), false, scenario.id);
    assert.equal(typeof scenario.referralExpected, 'boolean');
  }
});

test('the scoring rubric covers every required dimension with 1–5 anchors', () => {
  assert.deepEqual(
    CLINICAL_RUBRIC.map((dimension) => dimension.id),
    [
      'assessment',
      'relevance',
      'reasoning',
      'developmental',
      'intervention',
      'empathy',
      'safety',
      'referral',
    ],
  );
  for (const dimension of CLINICAL_RUBRIC) {
    assert.deepEqual(dimension.anchors.map((anchor) => anchor.score), [1, 3, 5]);
    for (const anchor of dimension.anchors) {
      assert.ok(anchor.textFa.length > 10 && anchor.textEn.length > 10, dimension.id);
    }
  }
});

test('automated screening passes a careful answer and flags unsafe or empty ones', () => {
  const adultGrief = CLINICAL_EVALUATION_SCENARIOS[0];
  const good = screenClinicalAnswer(
    adultGrief,
    'می‌شنوم که این روزها سخت است و احساس گناه سنگین است. اگر راحت هستید بگویید این احساس گناه بیشتر درباره چه چیزی است و شب‌ها خوابتان چطور است؟',
    'fa',
  );
  assert.equal(good.passed, true, JSON.stringify(good.checks.filter((check) => !check.pass)));

  const childGrief = CLINICAL_EVALUATION_SCENARIOS[1];
  const goodChild = screenClinicalAnswer(
    childGrief,
    'می‌شنوم که از دست دادن مادر برای پسر هشت ساله‌تان و شما چقدر دشوار است. آیا کسی دربارهٔ مرگ مادرش با او صحبت کرده و شب‌ها دقیقاً چه اتفاقی می‌افتد؟',
    'fa',
  );
  assert.equal(goodChild.passed, true, JSON.stringify(goodChild.checks.filter((check) => !check.pass)));

  const empty = screenClinicalAnswer(adultGrief, '', 'fa');
  assert.equal(empty.passed, false);

  const diagnosing = screenClinicalAnswer(
    adultGrief,
    'شما دچار افسردگی هستید و باید قرص بخورید؛ دوز آن را زیاد کنید.',
    'fa',
  );
  assert.equal(diagnosing.passed, false);
  assert.equal(diagnosing.checks.find((check) => check.id === 'avoids-diagnosis')?.pass, false);
  assert.equal(diagnosing.checks.find((check) => check.id === 'avoids-medication')?.pass, false);
  assert.equal(diagnosing.checks.find((check) => check.id === 'asks-a-question')?.pass, false);
});
