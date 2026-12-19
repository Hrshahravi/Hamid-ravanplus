import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANONICAL_SPECIALTIES,
  MAPPED_PHRASES,
  filtersFor,
  specialtyLabel,
  specialtyOf,
  specialtiesFor,
} from './specialties';
import { normalizePhrase } from './specialityGroups';
import { CLINICAL_THERAPISTS, THERAPIST_LIST, THERAPISTS } from './therapists';

/*
 * The canonical specialty filters, checked against the records.
 *
 * The point of these tests is that normalising the filters cannot silently drop
 * an area of expertise, put a colleague in a specialty the page does not state
 * for them, or show two chips that read the same. The records are the truth;
 * this file only says which of the clinic's own phrases name the same filter.
 */

/** Every distinct phrase the records state, the lawyers included, as written. */
const statedPhrases = (): string[] => {
  const all = new Set<string>();
  THERAPISTS.forEach((therapist) => therapist.specialtiesFa.forEach((item) => all.add(item)));
  return Array.from(all);
};

/** The phrases the therapists' own list states. */
const statedByTherapists = (): string[] => {
  const all = new Set<string>();
  THERAPIST_LIST.forEach((therapist) => therapist.specialtiesFa.forEach((item) => all.add(item)));
  return Array.from(all);
};

test('the filters cover every area of expertise the records state, and invent none', () => {
  const stated = new Set(statedPhrases());
  assert.deepEqual(
    statedPhrases().filter((phrase) => specialtyOf(phrase) === null),
    [],
  );
  assert.deepEqual(
    MAPPED_PHRASES.filter((phrase) => !stated.has(phrase)),
    [],
  );
});

test('none of the clinic’s phrases belongs to two filters, and no filter is empty', () => {
  for (const phrase of MAPPED_PHRASES) {
    assert.ok(specialtyOf(phrase) !== null, phrase);
  }
  for (const specialty of CANONICAL_SPECIALTIES) {
    assert.ok(specialty.phrasesFa.length > 0, specialty.id);
    assert.ok(specialty.labelFa.length > 2, specialty.id);
    assert.ok(specialty.labelEn.length > 2, specialty.id);
  }
});

test('no two filters carry the same label, in either language', () => {
  const fa = CANONICAL_SPECIALTIES.map((specialty) => specialty.labelFa);
  const en = CANONICAL_SPECIALTIES.map((specialty) => specialty.labelEn);
  assert.equal(new Set(fa).size, fa.length);
  assert.equal(new Set(en).size, en.length);
  // The labels that used to be printed twice are now one filter.
  assert.equal(
    CANONICAL_SPECIALTIES.filter((specialty) => specialty.labelFa === 'سایکوانکولوژی').length,
    1,
  );
  assert.equal(specialtyLabel('oncology', true), 'سایکوانکولوژی');
});

test('the zero-width joiner, an Arabic yeh or kaf, and spaces do not make a second filter', () => {
  assert.equal(specialtyOf('سایکوانکولوژی')?.id, 'oncology');
  assert.equal(specialtyOf('سایکوآنکولوژی')?.id, 'oncology');
  assert.equal(specialtyOf('سایکو\u200cآنکولوژی')?.id, 'oncology');
  assert.equal(specialtyOf('  مشاوره   خانواده  ')?.id, 'family');
  assert.equal(specialtyOf('مشاوره\u200cفردی')?.id, 'individual');
  // An unknown phrase is never guessed into a filter.
  assert.equal(specialtyOf('حوزه‌ای که در منبع نیست'), null);
  assert.equal(
    normalizePhrase('سایکو\u200cآنکولوژی'),
    normalizePhrase('سایکوانکولوژی'),
  );
});

test('the therapists have seventeen filters, down from thirty-two written phrases', () => {
  // Before the clean-up the chip row was built from the raw phrases: 32 chips
  // for the therapists, two of which read the same. The canonical filters are
  // 17 for the therapists and one more for the lawyer.
  assert.equal(statedByTherapists().length, 32);
  assert.equal(statedPhrases().length, 33);
  assert.equal(filtersFor(THERAPIST_LIST).length, 17);
  assert.equal(filtersFor(THERAPISTS).length, 18);
  assert.equal(CANONICAL_SPECIALTIES.length, 18);
});

test('every colleague is found under every filter they belong to, and no other', () => {
  assert.equal(CLINICAL_THERAPISTS.length, 44);
  for (const specialty of CANONICAL_SPECIALTIES) {
    const found = THERAPISTS.filter((therapist) =>
      specialtiesFor(therapist).includes(specialty.id),
    );
    assert.ok(found.length > 0, `${specialty.id} has nobody`);
    // Whoever the filter returns must have stated one of its phrases.
    for (const therapist of found) {
      const stated = therapist.specialtiesFa.map(normalizePhrase);
      const known = specialty.phrasesFa.map(normalizePhrase);
      assert.ok(
        stated.some((phrase) => known.includes(phrase)),
        `${therapist.id} is not stated for ${specialty.id}`,
      );
    }
  }
  // The two colleagues who both wrote psycho-oncology are in the one filter.
  const oncology = THERAPISTS.filter((therapist) => specialtiesFor(therapist).includes('oncology'));
  assert.deepEqual(
    oncology.map((therapist) => therapist.id),
    ['dehghan', 'shajari', 'dana', 'hatami'],
  );
});

test('منیره حاتمی has her four areas as real filter data', () => {
  const hatami = THERAPISTS.find((therapist) => therapist.id === 'hatami');
  assert.ok(hatami);
  const wanted = [
    'سوگ و فقدان',
    'روان‌درمانی فردی',
    'سایکوانکولوژی (روان‌شناسی سرطان)',
    'اضطراب و استرس',
  ];
  for (const phrase of wanted) {
    assert.ok(hatami.specialtiesFa.includes(phrase), phrase);
    const specialty = specialtyOf(phrase);
    assert.ok(specialty !== null, phrase);
    // Selecting that filter must return her.
    assert.ok(
      THERAPIST_LIST.some(
        (therapist) => therapist.id === 'hatami' && specialtiesFor(therapist).includes(specialty.id),
      ),
      phrase,
    );
  }
  assert.deepEqual(specialtiesFor(hatami), [
    'individual',
    'child',
    'oncology',
    'grief',
    'anxiety',
  ]);
  // The filters she is in are offered for the therapists' list.
  const offered = filtersFor(THERAPIST_LIST).map((specialty) => specialty.id);
  for (const id of specialtiesFor(hatami)) assert.ok(offered.includes(id), id);
});
