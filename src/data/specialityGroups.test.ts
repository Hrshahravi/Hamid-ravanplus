import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILY_ORDER, MAPPED_PHRASES, familyOf, normalizePhrase } from './specialityGroups';
import { THERAPIST_LIST } from './therapists';

/*
 * The proposed grouping, checked against the records rather than against itself.
 *
 * The point of these tests is that the proposal cannot silently lose an area of
 * expertise or invent one: if the clinic's page ever states a new phrase, this
 * fails until somebody decides which family it belongs to. The phrases are
 * compared after normalization, because the zero-width joiner and the Arabic
 * yeh and kaf differ between keyboards while reading as the same phrase.
 */

const areasOf = (): string[] => {
  const all = new Set<string>();
  THERAPIST_LIST.forEach((therapist) => therapist.specialtiesFa.forEach((item) => all.add(item)));
  return Array.from(all).sort();
};

test('the clinic states twenty-nine areas of expertise', () => {
  assert.equal(areasOf().length, 29);
});

test('every area of expertise the clinic states has a family', () => {
  assert.deepEqual(
    areasOf().filter((area) => familyOf(area) === null),
    [],
  );
});

test('the proposal invents no area of expertise', () => {
  const stated = new Set(areasOf().map(normalizePhrase));
  assert.deepEqual(
    MAPPED_PHRASES.map(normalizePhrase).filter((phrase) => !stated.has(phrase)),
    [],
  );
});

test('one phrase has one family, and that family is one the product knows', () => {
  const normalized = MAPPED_PHRASES.map(normalizePhrase);
  assert.equal(new Set(normalized).size, normalized.length);
  for (const phrase of MAPPED_PHRASES) {
    const family = familyOf(phrase);
    assert.ok(family !== null && FAMILY_ORDER.includes(family), phrase);
  }
});

test('a joiner, an Arabic yeh or kaf, and extra spaces do not change the family', () => {
  // The same phrase, with a zero-width joiner inside a word and extra spaces.
  assert.equal(familyOf('مشاو\u200cره بالینی'), familyOf('مشاوره بالینی'));
  assert.equal(familyOf('  مشاوره   بالینی  '), familyOf('مشاوره بالینی'));
  // Arabic yeh (U+064A) and kaf (U+0643), as an Arabic keyboard writes them.
  assert.equal(familyOf('استعداد\u064aابي'), familyOf('استعدادیابی'));
  // An unknown phrase is never guessed into a family.
  assert.equal(familyOf('حوزه‌ای که در منبع نیست'), null);
});

test('no family is empty', () => {
  const areas = areasOf();
  for (const family of FAMILY_ORDER) {
    const members = areas.filter((area) => familyOf(area) === family);
    assert.ok(members.length > 0, `${family} holds nothing`);
  }
});
