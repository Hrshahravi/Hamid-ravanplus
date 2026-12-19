import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  FACE_PORTRAITS,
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
 * wrong colleague, point at a file nobody downloaded or published, or be shown
 * without the clinic's permission. A name in an alt text is compared word for
 * word, because that is the only place the clinic says who an image is.
 */

const ORIGINALS = join(process.cwd(), 'portraits', 'originals');
const ENHANCED = join(process.cwd(), 'portraits', 'enhanced');
const PUBLISHED = join(process.cwd(), 'public', 'portraits');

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

test('the clinic has allowed the photographs, so every face is published', () => {
  assert.equal(PORTRAIT_REUSE_PERMISSION, 'verified');
  const slug = (id: string) => id.replace(/\s+/g, '-');
  const faces = PORTRAITS.filter((portrait) => portrait.kind === 'portrait');
  assert.equal(faces.length, 45);

  for (const portrait of faces) {
    const url = portraitUrl(portrait.id);
    assert.ok(url?.endsWith(`portraits/${slug(portrait.id)}.webp`), portrait.id);
    // The published copy must be the enhanced file itself, not a stand-in.
    const published = join(PUBLISHED, `${slug(portrait.id)}.webp`);
    const enhanced = join(ENHANCED, `${slug(portrait.id)}.webp`);
    assert.ok(existsSync(published), `${portrait.id} is not in public/portraits`);
    assert.deepEqual(
      new Uint8Array(readFileSync(published)),
      new Uint8Array(readFileSync(enhanced)),
      `${portrait.id} is not the enhanced file`,
    );
  }

  // The logo beside one colleague is never used as her portrait.
  assert.equal(portraitUrl('kashouli'), undefined);
  assert.equal(portraitFor('kashouli')?.kind, 'logo');
});

test('every card shows its colleague’s own photograph, but for the one with a logo', () => {
  const slug = (id: string) => id.replace(/\s+/g, '-');
  for (const therapist of THERAPISTS) {
    if (therapist.id === 'kashouli') {
      assert.equal(therapist.photoUrl, undefined);
    } else {
      assert.ok(
        therapist.photoUrl?.endsWith(`portraits/${slug(therapist.id)}.webp`),
        therapist.id,
      );
    }
  }
});

test('no photograph is published for a colleague it does not belong to', () => {
  const published = readdirSync(PUBLISHED).filter((name) => name.endsWith('.webp'));
  const expected = FACE_PORTRAITS.map((portrait) => `${portrait.id.replace(/\s+/g, '-')}.webp`);
  assert.deepEqual(published.sort(), expected.sort());
});
