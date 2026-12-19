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

/** Every distinct phrase the therapists' records state, as the page writes it. */
const statedPhrases = (): string[] => {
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

test('the two spellings, a joiner and Arabic letters do not make a second filter', () => {
  /*
   * The clinic wrote «سایکوانکولوژی» in one card and «سایکوآنکولوژی» (with آ) in
   * another: two phrases, one specialty. The phrases are taken from the
   * taxonomy and the joiner is written as an escape, so no invisible character
   * typed into this file can make the test say something other than what it
   * checks.
   */
  const oncology = CANONICAL_SPECIALTIES.find((specialty) => specialty.id === 'oncology');
  assert.ok(oncology);
  const [first, second] = oncology.phrasesFa;
  assert.equal(specialtyOf(first)?.id, 'oncology');
  assert.equal(specialtyOf(second)?.id, 'oncology');

  // The two spellings the clinic wrote are different strings, one filter.
  assert.notEqual(first, second);
  assert.equal(specialtyOf(first)?.id, specialtyOf(second)?.id);

  // A zero-width joiner is what a Persian keyboard writes in place of a space.
  const withJoiner = `${first.slice(0, 4)}\u200c${first.slice(4)}`;
  assert.notEqual(withJoiner, first);
  assert.equal(specialtyOf(withJoiner)?.id, 'oncology');

  // Spaces around and inside a phrase do not make a second filter.
  assert.equal(specialtyOf('  مشاوره   خانواده  ')?.id, 'family');
  assert.equal(specialtyOf('مشاوره  فردی')?.id, 'individual');

  // Arabic yeh and kaf, as an Arabic keyboard writes them, are the same letters.
  const arabic = first.replace(/\u06cc/g, '\u064a').replace(/\u06a9/g, '\u0643');
  assert.notEqual(arabic, first);
  assert.equal(specialtyOf(arabic)?.id, 'oncology');

  // An unknown phrase is never guessed into a filter.
  assert.equal(specialtyOf('حوزه‌ای که در منبع نیست'), null);
});

test('the therapists have seventeen filters, down from thirty-two written phrases', () => {
  // Before the clean-up the chip row was built from the raw phrases: 32 chips
  // for the therapists, two of which read the same. The canonical filters are
  // 17, every one with a therapist behind it.
  assert.equal(statedPhrases().length, 32);
  assert.equal(filtersFor(THERAPIST_LIST).length, 17);
  assert.equal(CANONICAL_SPECIALTIES.length, 17);
});

test('the lawyer’s area stays on his record but is not a filter', () => {
  // The public directory is therapists-only, so a filter has to find one. His
  // record is kept inside the data, and its phrase is unmapped rather than lost.
  const heydari = THERAPISTS.find((therapist) => therapist.id === 'heydari');
  assert.ok(heydari);
  assert.ok(heydari.specialtiesFa.includes('مشاوره حقوق خانواده'));
  assert.equal(specialtyOf('مشاوره حقوق خانواده'), null);
  assert.deepEqual(specialtiesFor(heydari), []);
  assert.ok(!CANONICAL_SPECIALTIES.some((specialty) => specialty.id === 'legal-family'));
});

test('every therapist is found under every filter they belong to, and no other', () => {
  assert.equal(CLINICAL_THERAPISTS.length, 44);
  for (const specialty of CANONICAL_SPECIALTIES) {
    const found = THERAPIST_LIST.filter((therapist) =>
      specialtiesFor(therapist).includes(specialty.id),
    );
    assert.ok(found.length > 0, `${specialty.id} has no therapist`);
    // Whoever the filter returns must have stated one of its phrases, and every
    // one who stated it is returned: selecting a filter never misses anyone.
    for (const therapist of THERAPIST_LIST) {
      const stated = therapist.specialtiesFa.map(normalizePhrase);
      const known = specialty.phrasesFa.map(normalizePhrase);
      const belongs = stated.some((phrase) => known.includes(phrase));
      assert.equal(
        specialtiesFor(therapist).includes(specialty.id),
        belongs,
        `${therapist.id} and ${specialty.id}`,
      );
    }
  }
  // The two spellings and the owner's added area: one filter returns all four,
  // with the pinned colleague leading the list.
  const oncology = THERAPIST_LIST.filter((therapist) =>
    specialtiesFor(therapist).includes('oncology'),
  );
  assert.deepEqual(
    oncology.map((therapist) => therapist.id),
    ['hatami', 'dehghan', 'shajari', 'dana'],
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
