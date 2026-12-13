import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILY_ORDER, MAPPED_PHRASES, familyOf } from './specialityGroups';
import { THERAPIST_LIST } from './therapists';

/*
 * The proposed grouping, checked against the records rather than against itself.
 *
 * The point of these tests is that the proposal cannot silently lose an area of
 * expertise or invent one: if the clinic's page ever states a new phrase, this
 * fails until somebody decides which family it belongs to.
 */

const areasOf = (): string[] => {
  const all = new Set<string>();
  THERAPIST_LIST.forEach((therapist) => therapist.specialtiesFa.forEach((item) => all.add(item)));
  return Array.from(all).sort();
};

test('every area of expertise the clinic states has a family', () => {
  const areas = areasOf();
  assert.equal(areas.length, 29);
  assert.deepEqual(areas.filter((area) => familyOf(area) === null), []);
});

test('the proposal invents no area of expertise', () => {
  const areas = areasOf();
  assert.deepEqual(MAPPED_PHRASES.filter((phrase) => !areas.includes(phrase)), []);
});

test('one phrase has one family, and that family is one the product knows', () => {
  assert.equal(new Set(MAPPED_PHRASES).size, MAPPED_PHRASES.length);
  for (const phrase of MAPPED_PHRASES) {
    const family = familyOf(phrase);
    assert.ok(family !== null && FAMILY_ORDER.includes(family), phrase);
  }
});

test('no family is empty', () => {
  const areas = areasOf();
  for (const family of FAMILY_ORDER) {
    const members = areas.filter((area) => familyOf(area) === family);
    assert.ok(members.length > 0, `${family} holds nothing`);
  }
});
