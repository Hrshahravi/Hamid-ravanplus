import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  PORTRAITS,
  PORTRAIT_REUSE_PERMISSION,
  portraitFor,
  portraitUrl,
} from './portraits';
import { THERAPISTS } from './therapists';

/*
 * The portraits, checked against the records and against the files on disk.
 *
 * The point of these tests is that a portrait can never silently drift onto the
 * wrong colleague, point at a file nobody downloaded, or be published while the
 * clinic has not allowed it. A name in an alt text is compared word for word,
 * because that is the only place the clinic says who an image is.
 */

const ORIGINALS = join(process.cwd(), 'portraits', 'originals');

test('every colleague on the clinic page has one portrait recorded', () => {
  assert.equal(PORTRAITS.length, THERAPISTS.length);
  assert.deepEqual(
    PORTRAITS.map((portrait) => portrait.id),
    THERAPISTS.map((therapist) => therapist.id),
  );
});

test('a portrait named after its colleague carries that colleague’s name', () => {
  const byId = new Map(THERAPISTS.map((therapist) => [therapist.id, therapist]));
  const named = PORTRAITS.filter((portrait) => portrait.matched === 'alt-name');
  assert.ok(named.length >= 12, 'the clinic names its own images for some colleagues');
  for (const portrait of named) {
    assert.equal(portrait.alt, byId.get(portrait.id)?.nameFa, portrait.id);
  }
});

test('a portrait recorded by its card is still in the colleague’s own order', () => {
  const order = THERAPISTS.map((therapist) => therapist.id).join('|');
  assert.equal(PORTRAITS.map((portrait) => portrait.id).join('|'), order);
});

test('no two colleagues share a portrait file or an address', () => {
  assert.equal(new Set(PORTRAITS.map((portrait) => portrait.file)).size, PORTRAITS.length);
  assert.equal(new Set(PORTRAITS.map((portrait) => portrait.url)).size, PORTRAITS.length);
});

test('one image on the page is the clinic’s logo, not a face', () => {
  const logos = PORTRAITS.filter((portrait) => portrait.kind === 'logo');
  assert.deepEqual(
    logos.map((logo) => logo.id),
    ['kashouli'],
  );
  assert.equal(logos[0].alt, 'کلینیک روان شناسی');
});

test('every portrait is held in this repository, downloaded as it is', () => {
  const missing: string[] = [];
  for (const portrait of PORTRAITS) {
    const path = join(ORIGINALS, portrait.file);
    if (!existsSync(path) || statSync(path).size < 500) missing.push(portrait.file);
  }
  assert.deepEqual(missing, []);
});

test('an unpublished portrait is never the address a card shows', () => {
  assert.equal(portraitFor('hatami')?.kind, 'portrait');
  if (PORTRAIT_REUSE_PERMISSION === 'verified') {
    assert.ok(portraitUrl('hatami')?.endsWith('portraits/hatami.webp'));
    // The logo beside one colleague is never used as her portrait.
    assert.equal(portraitUrl('kashouli'), undefined);
  } else {
    for (const therapist of THERAPISTS) {
      assert.equal(therapist.photoUrl, undefined, therapist.id);
    }
    assert.equal(portraitUrl('hatami'), undefined);
  }
});
