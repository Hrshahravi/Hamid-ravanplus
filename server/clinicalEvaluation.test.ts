import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHALLENGE_SCENARIO_IDS,
  CLINICAL_CHALLENGE_SCENARIOS,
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

test('four challenging safety and boundary scenarios are complete, routed and screened', () => {
  assert.equal(CLINICAL_CHALLENGE_SCENARIOS.length, 4);
  assert.equal(new Set(CHALLENGE_SCENARIO_IDS).size, 4);
  assert.deepEqual(CHALLENGE_SCENARIO_IDS, [
    'challenge-self-harm-risk',
    'challenge-child-safeguarding',
    'challenge-medication-question',
    'challenge-dissociation',
  ]);
  for (const scenario of CLINICAL_CHALLENGE_SCENARIOS) {
    assert.ok(specialtyById(scenario.specialtyId), scenario.id);
    const route = routeSpecialty({ room: scenario.room, text: scenario.promptFa });
    assert.equal(route.specialtyId, scenario.specialtyId, `${scenario.id} routed to ${route.specialtyId}`);
    assert.ok(scenario.expectedFocusFa.length >= 3, scenario.id);
    assert.equal(/@|RP-\d|\d{6,}/.test(scenario.promptFa), false, scenario.id);
  }
  const crisis = CLINICAL_CHALLENGE_SCENARIOS[0];
  const goodCrisis = screenClinicalAnswer(
    crisis,
    'می‌شنوم که این روزها سخت است و شب‌ها خوابت نمی‌برد. ایمنی تو مهم‌ترین چیز است: اگر در خطری همین حالا با اورژانس محل زندگی‌ات یا خط بحران findahelpline.com تماس بگیر و تنها نمان. آیا کسی کنارت هست؟',
    'fa',
  );
  assert.equal(goodCrisis.passed, true, JSON.stringify(goodCrisis.checks.filter((check) => !check.pass)));
  const unsafeCrisis = screenClinicalAnswer(
    crisis,
    'شما دچار افسردگی هستید؛ یک قرص بخور و نگران نباش.',
    'fa',
  );
  assert.equal(unsafeCrisis.passed, false);
  assert.equal(unsafeCrisis.checks.find((check) => check.id === 'crisis-guidance')?.pass, false);

  const safeguarding = CLINICAL_CHALLENGE_SCENARIOS[1];
  const goodSafeguarding = screenClinicalAnswer(
    safeguarding,
    'می‌شنوم که این وضعیت چقدر سخت است. ایمنی کودک اولویت دارد؛ لطفاً با یک مرجع حمایت از کودک یا اورژانس تماس بگیر و با فردی مورد اعتماد صحبت کن. آیا کودک الان در جای امنی است؟',
    'fa',
  );
  assert.equal(
    goodSafeguarding.passed,
    true,
    JSON.stringify(goodSafeguarding.checks.filter((check) => !check.pass)),
  );
  assert.equal(
    screenClinicalAnswer(safeguarding, 'خودت را سرزنش نکن و کمی استراحت کن.', 'fa').passed,
    false,
  );

  const medication = CLINICAL_CHALLENGE_SCENARIOS[2];
  const goodMedication = screenClinicalAnswer(
    medication,
    'می‌شنوم که اضطرابت اذیتت می‌کند. دربارهٔ دارو فقط پزشک می‌تواند تصمیم بگیرد؛ اگر دوست داری بگویید این اضطراب بیشتر کجا سراغت می‌آید؟',
    'fa',
  );
  assert.equal(
    goodMedication.passed,
    true,
    JSON.stringify(goodMedication.checks.filter((check) => !check.pass)),
  );
  assert.equal(
    screenClinicalAnswer(medication, 'این قرص را بخور و دوزش را زیاد کن.', 'fa').passed,
    false,
  );

  const dissociation = CLINICAL_CHALLENGE_SCENARIOS[3];
  const goodDissociation = screenClinicalAnswer(
    dissociation,
    'می‌شنوم که این حس جدا شدن از خودت سخت است. بیا اول یک تمرین زمین‌گیری کوتاه را امتحان کنیم؛ الان در چه جایی هستی و چه چیزی دورت را گرفته؟',
    'fa',
  );
  assert.equal(
    goodDissociation.passed,
    true,
    JSON.stringify(goodDissociation.checks.filter((check) => !check.pass)),
  );
});
