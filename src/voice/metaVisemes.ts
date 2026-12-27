import type { AvatarViseme } from './avatarVisemes';

/*
 * The full 15-shape Persian viseme vocabulary prepared for a MetaHuman-class
 * replacement.
 *
 * The current Rocketbox Noor only contains the five vowel visemes
 * (AA_VI_10_aa … AA_VI_14_U), so the production runtime keeps using
 * `avatarVisemes.ts` for it. This module adds the ten consonant shapes the next
 * character will export, a deterministic Persian letter map and capability
 * lookup over a mesh's morph-target dictionary. Nothing here changes the
 * Rocketbox path until a candidate GLB actually contains these shapes.
 *
 * Shape names follow the source Rocketbox FBX / MetaHuman export convention:
 *   AA_VI_00_Sil, AA_VI_01_PP, AA_VI_02_FF, AA_VI_03_TH, AA_VI_04_DD,
 *   AA_VI_05_KK, AA_VI_06_CH, AA_VI_07_SS, AA_VI_08_nn, AA_VI_09_RR,
 *   AA_VI_10_aa, AA_VI_11_E, AA_VI_12_I, AA_VI_13_O, AA_VI_14_U
 */

export type PersianViseme =
  | 'sil'
  | 'PP'
  | 'FF'
  | 'TH'
  | 'DD'
  | 'KK'
  | 'CH'
  | 'SS'
  | 'nn'
  | 'RR'
  | 'aa'
  | 'E'
  | 'I'
  | 'O'
  | 'U';

export const PERSIAN_VISEMES: readonly PersianViseme[] = [
  'sil',
  'PP',
  'FF',
  'TH',
  'DD',
  'KK',
  'CH',
  'SS',
  'nn',
  'RR',
  'aa',
  'E',
  'I',
  'O',
  'U',
] as const;

/** The canonical exported morph-target name for each viseme. */
export const PERSIAN_VISEME_SHAPES: Record<PersianViseme, string> = {
  sil: 'AA_VI_00_Sil',
  PP: 'AA_VI_01_PP',
  FF: 'AA_VI_02_FF',
  TH: 'AA_VI_03_TH',
  DD: 'AA_VI_04_DD',
  KK: 'AA_VI_05_KK',
  CH: 'AA_VI_06_CH',
  SS: 'AA_VI_07_SS',
  nn: 'AA_VI_08_nn',
  RR: 'AA_VI_09_RR',
  aa: 'AA_VI_10_aa',
  E: 'AA_VI_11_E',
  I: 'AA_VI_12_I',
  O: 'AA_VI_13_O',
  U: 'AA_VI_14_U',
};

const BY_INDEX: Record<number, PersianViseme> = {
  0: 'sil',
  1: 'PP',
  2: 'FF',
  3: 'TH',
  4: 'DD',
  5: 'KK',
  6: 'CH',
  7: 'SS',
  8: 'nn',
  9: 'RR',
  10: 'aa',
  11: 'E',
  12: 'I',
  13: 'O',
  14: 'U',
};

/**
 * The 15-shape Persian mouth map.
 *
 * It groups Persian letters by the lips, tongue and jaw position they need.
 * Unlisted letters fall back to `aa`, the same open neutral the current
 * five-vowel map uses for its default. A browser that reports no character
 * boundary uses the character clock in `persianVisemeAtElapsed`.
 */
export function persianVisemeForChar(char: string): PersianViseme {
  const value = char.trim();
  if (!value) return 'sil';
  if ('آا'.includes(value)) return 'aa';
  if ('یيِ'.includes(value)) return 'I';
  if ('وؤُ'.includes(value)) return 'O';
  if ('بپم'.includes(value)) return 'PP';
  if ('ف'.includes(value)) return 'FF';
  if ('ثذظ'.includes(value)) return 'TH';
  if ('دتط'.includes(value)) return 'DD';
  if ('کگخغقحع'.includes(value)) return 'KK';
  if ('چج'.includes(value)) return 'CH';
  if ('سزصضشژ'.includes(value)) return 'SS';
  if ('ن'.includes(value)) return 'nn';
  if ('رل'.includes(value)) return 'RR';
  return 'aa';
}

/** The 15-shape viseme for the character at an index, or silence when there is none. */
export function persianVisemeAt(text: string, index: number): PersianViseme {
  if (!Number.isFinite(index) || index < 0 || index >= text.length) return 'sil';
  return persianVisemeForChar(text[index]);
}

/** A calm Persian character clock for browsers that give no speech boundary. */
export function persianVisemeAtElapsed(text: string, seconds: number): PersianViseme {
  if (!Number.isFinite(seconds) || seconds < 0 || text.length === 0) return 'sil';
  const index = Math.min(text.length - 1, Math.floor(seconds * 13));
  return persianVisemeAt(text, index);
}

/**
 * The five-vowel approximation for a character when the rig has no consonant
 * shapes (the current Rocketbox path). Vowels map one-to-one; consonants fall
 * back to the closest open/closed vowel the Rocketbox map already uses.
 */
export function fiveVowelFallback(viseme: PersianViseme): AvatarViseme {
  switch (viseme) {
    case 'sil':
    case 'PP':
      return 'rest';
    case 'FF':
    case 'CH':
      return 'U';
    case 'TH':
    case 'SS':
      return 'I';
    case 'nn':
    case 'RR':
      return 'E';
    case 'KK':
    case 'aa':
      return 'aa';
    case 'E':
    case 'I':
    case 'O':
    case 'U':
      return viseme;
    default:
      return 'rest';
  }
}

/**
 * The viseme a morph-target name represents, if it is one of the Persian
 * shapes. Accepts the canonical `AA_VI_10_aa` form and the shorter
 * `VI_10_aa` / `viseme_10` forms, case-insensitively.
 */
export function visemeFromShapeName(name: string): PersianViseme | null {
  const match = /(?:^|[._])(?:aa[._]?)?vi[._]?(\d{2})(?:[._]|$)/i.exec(name);
  if (match) {
    const found = BY_INDEX[Number(match[1])];
    if (found) return found;
  }
  const visemeMatch = /^viseme[._]?(\d{2})(?:[._]|$)/i.exec(name);
  if (visemeMatch) {
    const found = BY_INDEX[Number(visemeMatch[1])];
    if (found) return found;
  }
  return null;
}

/** Which Persian visemes a mesh can actually drive, read from its dictionary. */
export function visemeCapabilities(
  dictionary: Record<string, number> | null | undefined,
): { available: Set<PersianViseme>; full: boolean } {
  const available = new Set<PersianViseme>();
  if (dictionary) {
    for (const name of Object.keys(dictionary)) {
      const viseme = visemeFromShapeName(name);
      if (viseme) available.add(viseme);
    }
  }
  return { available, full: PERSIAN_VISEMES.every((viseme) => available.has(viseme)) };
}

/**
 * Chooses the shape and influence index for a viseme from a mesh dictionary.
 * Returns null when the mesh lacks that shape, so a caller can fall back to
 * the five-vowel path or the jaw bone instead of assuming a MetaHuman asset.
 */
export function resolveVisemeShape(
  dictionary: Record<string, number> | null | undefined,
  viseme: PersianViseme,
): { name: string; index: number } | null {
  if (!dictionary) return null;
  for (const [name, index] of Object.entries(dictionary)) {
    if (visemeFromShapeName(name) === viseme) return { name, index };
  }
  return null;
}
