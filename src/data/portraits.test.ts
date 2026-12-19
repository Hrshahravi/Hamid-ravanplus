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
  const recorded = PORTRAITS.map((portrait) => portrait.id).sort();
  const colleagues = THERAPISTS.map((therapist) => therapist.id).sort();
  assert.deepEqual(recorded, colleagues);
  assert.equal(new Set(recorded).size, recorded.length);
});

test('a portrait named after its colleague carries that colleague’s name', () => {
  const byId = new Map(THERAPISTS.map((therapist) => [therapist.id, therapist]));
  const named = PORTRAITS.filter((portrait) => portrait.matched === 'alt-name');
  assert.equal(named.length, 12);
  for (const portrait of named) {
    assert.equal(portrait.alt, byId.get(portrait.id)?.nameFa, portrait.id);
  }
  assert.equal(
    PORTRAITS.filter((portrait) => portrait.matched === 'card-order').length,
    34,
  );
});

test('the photographs keep the clinic’s page order, apart from one list entry', () => {
  const recorded = PORTRAITS.map((portrait) => portrait.id);
  const colleagues = THERAPISTS.map((therapist) => therapist.id);
  /*
   * The images stand on the clinic's page in the order the clinic lists the
   * colleagues, and the image order above is that order. The records list one
   * colleague, نسیم نجفی, before منیره حاتمی; her photograph is the last image
   * on the page and hers is the only card whose alt is not a name that could
   * settle it, so the pairing is read against the page's order, not the
   * records' list. Everything else lines up exactly.
   */
  assert.deepEqual(
    recorded.filter((id) => id !== 'najafi'),
    colleagues.filter((id) => id !== 'najafi'),
  );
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
