import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PERSIAN_VISEMES,
  PERSIAN_VISEME_SHAPES,
  fiveVowelFallback,
  persianVisemeAt,
  persianVisemeAtElapsed,
  persianVisemeForChar,
  resolveVisemeShape,
  visemeCapabilities,
  visemeFromShapeName,
} from './metaVisemes.ts';

/*
 * The 15-shape Persian viseme vocabulary prepared for the next avatar.
 * These tests do not touch the Rocketbox runtime: they prove the letter map,
 * the exported shape names and the capability lookup are deterministic and
 * never assume a shape a mesh does not have.
 */

test('all fifteen shapes have canonical names and round-trip through the parser', () => {
  assert.equal(PERSIAN_VISEMES.length, 15);
  for (const viseme of PERSIAN_VISEMES) {
    const name = PERSIAN_VISEME_SHAPES[viseme];
    assert.match(name, /^AA_VI_\d{2}_/);
    assert.equal(visemeFromShapeName(name), viseme, name);
    assert.equal(visemeFromShapeName(name.toLowerCase()), viseme, name);
  }
  assert.equal(PERSIAN_VISEME_SHAPES.sil, 'AA_VI_00_Sil');
  assert.equal(PERSIAN_VISEME_SHAPES.PP, 'AA_VI_01_PP');
  assert.equal(PERSIAN_VISEME_SHAPES.aa, 'AA_VI_10_aa');
  assert.equal(PERSIAN_VISEME_SHAPES.U, 'AA_VI_14_U');
  assert.equal(visemeFromShapeName('AK_25_JawOpen'), null);
  assert.equal(visemeFromShapeName('not a viseme'), null);
});

test('Persian letters map to a mouth shape, and silence is explicit', () => {
  assert.equal(persianVisemeForChar('آ'), 'aa');
  assert.equal(persianVisemeForChar('ا'), 'aa');
  assert.equal(persianVisemeForChar('ی'), 'I');
  assert.equal(persianVisemeForChar('و'), 'O');
  assert.equal(persianVisemeForChar('ب'), 'PP');
  assert.equal(persianVisemeForChar('پ'), 'PP');
  assert.equal(persianVisemeForChar('م'), 'PP');
  assert.equal(persianVisemeForChar('ف'), 'FF');
  assert.equal(persianVisemeForChar('ث'), 'TH');
  assert.equal(persianVisemeForChar('د'), 'DD');
  assert.equal(persianVisemeForChar('ط'), 'DD');
  assert.equal(persianVisemeForChar('ک'), 'KK');
  assert.equal(persianVisemeForChar('خ'), 'KK');
  assert.equal(persianVisemeForChar('چ'), 'CH');
  assert.equal(persianVisemeForChar('ج'), 'CH');
  assert.equal(persianVisemeForChar('س'), 'SS');
  assert.equal(persianVisemeForChar('ش'), 'SS');
  assert.equal(persianVisemeForChar('ن'), 'nn');
  assert.equal(persianVisemeForChar('ر'), 'RR');
  assert.equal(persianVisemeForChar('ل'), 'RR');
  assert.equal(persianVisemeForChar(' '), 'sil');
  assert.equal(persianVisemeForChar(''), 'sil');
});

test('the character boundary and the elapsed clock stay inside the text', () => {
  const answer = 'سلام، حالت چطور است؟';
  assert.equal(persianVisemeAt(answer, 0), persianVisemeForChar('س'));
  assert.equal(persianVisemeAt(answer, 1), persianVisemeForChar('ل'));
  assert.equal(persianVisemeAt(answer, -1), 'sil');
  assert.equal(persianVisemeAt(answer, 999), 'sil');
  assert.equal(persianVisemeAtElapsed(answer, 0), persianVisemeForChar('س'));
  assert.equal(persianVisemeAtElapsed(answer, 999), persianVisemeForChar('؟'));
  assert.equal(persianVisemeAtElapsed('', 1), 'sil');
  assert.equal(persianVisemeAtElapsed(answer, -1), 'sil');
});

test('the five-vowel fallback keeps consonant shapes usable on Rocketbox', () => {
  assert.equal(fiveVowelFallback('sil'), 'rest');
  assert.equal(fiveVowelFallback('PP'), 'rest');
  assert.equal(fiveVowelFallback('FF'), 'U');
  assert.equal(fiveVowelFallback('CH'), 'U');
  assert.equal(fiveVowelFallback('TH'), 'I');
  assert.equal(fiveVowelFallback('SS'), 'I');
  assert.equal(fiveVowelFallback('nn'), 'E');
  assert.equal(fiveVowelFallback('RR'), 'E');
  assert.equal(fiveVowelFallback('KK'), 'aa');
  for (const vowel of ['aa', 'E', 'I', 'O', 'U'] as const) {
    assert.equal(fiveVowelFallback(vowel), vowel);
  }
});

test('capabilities read only the shapes the mesh actually has', () => {
  const rocketbox: Record<string, number> = {
    AK_25_JawOpen: 0,
    AA_VI_10_aa: 1,
    AA_VI_11_E: 2,
    AA_VI_12_I: 3,
    AA_VI_13_O: 4,
    AA_VI_14_U: 5,
  };
  const five = visemeCapabilities(rocketbox);
  assert.equal(five.full, false);
  assert.equal(five.available.size, 5);
  assert.equal(five.available.has('aa'), true);
  assert.equal(five.available.has('PP'), false);
  assert.equal(resolveVisemeShape(rocketbox, 'aa')?.name, 'AA_VI_10_aa');
  assert.equal(resolveVisemeShape(rocketbox, 'PP'), null);
  assert.equal(visemeCapabilities(null).full, false);

  const fullDictionary: Record<string, number> = {};
  PERSIAN_VISEMES.forEach((viseme, index) => {
    fullDictionary[PERSIAN_VISEME_SHAPES[viseme]] = index;
  });
  const full = visemeCapabilities(fullDictionary);
  assert.equal(full.full, true);
  assert.equal(full.available.size, 15);
  assert.equal(resolveVisemeShape(fullDictionary, 'PP')?.index, 1);
  assert.equal(resolveVisemeShape(fullDictionary, 'sil')?.index, 0);
});
