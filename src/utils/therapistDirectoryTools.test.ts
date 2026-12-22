import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Therapist } from '../data/therapists';
import {
  compareRowsFor,
  parseShortlist,
  shareTextFor,
  shareUrlFor,
  therapistIdFromHash,
  toggleShortlist,
} from './therapistDirectoryTools';

const base = (overrides: Partial<Therapist> = {}): Therapist => ({
  id: 'hatami',
  nameFa: 'منیره حاتمی',
  category: 'clinical',
  credentials: ['licensed', 'member'],
  degrees: ['phdCandidate'],
  rolesFa: ['مشاور دانشگاه'],
  specialtiesFa: ['سوگ و فقدان', 'اضطراب و استرس'],
  online: 'not-stated',
  inPerson: 'stated',
  sourceUrl: 'https://example.test/source',
  ...overrides,
});

test('a shortlist keeps only known colleague ids, once each', () => {
  const valid = ['hatami', 'dana'];
  assert.deepEqual(parseShortlist('["hatami","dana","hatami","stranger",7,null]', valid), [
    'hatami',
    'dana',
  ]);
  assert.deepEqual(parseShortlist('not json', valid), []);
  assert.deepEqual(parseShortlist(null, valid), []);
});

test('the shortlist toggle saves and removes the same colleague', () => {
  assert.deepEqual(toggleShortlist([], 'hatami'), ['hatami']);
  assert.deepEqual(toggleShortlist(['hatami'], 'hatami'), []);
  assert.deepEqual(toggleShortlist(['hatami'], 'dana'), ['hatami', 'dana']);
});

test('a shared profile link opens a real colleague and ignores an unknown one', () => {
  const valid = ['hatami', 'dana'];
  assert.equal(therapistIdFromHash('#/pathways/hatami', valid), 'hatami');
  assert.equal(therapistIdFromHash('#/pathways/hatami/', valid), 'hatami');
  assert.equal(therapistIdFromHash('#/pathways/stranger', valid), null);
  assert.equal(therapistIdFromHash('#/pathways', valid), null);
  assert.equal(
    shareUrlFor('hatami', 'https://hrshahravi.github.io/Hamid-ravanplus/'),
    'https://hrshahravi.github.io/Hamid-ravanplus/#/pathways/hatami',
  );
});

test('the share summary carries only stated facts and the profile link', () => {
  const url = 'https://hrshahravi.github.io/Hamid-ravanplus/#/pathways/hatami';
  const text = shareTextFor(base(), true, url);
  assert.match(text, /منیره حاتمی/);
  assert.match(text, /مشاور دانشگاه/);
  assert.match(text, /سوگ و فقدان/);
  assert.match(text, /#\/pathways\/hatami/);
  // Nothing the source does not state is presented as a fact.
  assert.doesNotMatch(text, /تلفن|شماره تماس|تعرفه/);
});

test('the comparison marks a fact the clinic does not state as missing', () => {
  const rows = compareRowsFor(base(), base({ id: 'dana', online: 'stated' }), true);
  const online = rows.find((row) => row.id === 'online');
  assert.ok(online);
  assert.equal(online.a, null);
  assert.match(online.b ?? '', /اعلام‌شده/);
  const inPerson = rows.find((row) => row.id === 'in-person');
  assert.match(inPerson?.a ?? '', /حضوری/);
  const missingCredentials = compareRowsFor(
    base({ credentials: [] }),
    base(),
    true,
  ).find((row) => row.id === 'credentials');
  assert.equal(missingCredentials?.a, null);
});
