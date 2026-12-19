/*
 * Grouping of the clinic's areas of expertise — a PROPOSAL, not a clinical fact.
 *
 * The phrases below are exactly what the centre's own page writes for each
 * colleague, plus the three areas added to منیره حاتمی's record at the project
 * owner's request; `src/data/therapists.ts` keeps them untouched. Nothing here
 * renames a speciality, merges two of them into a new one, or adds an area the
 * source does not state. This file only puts the phrases into families, so a
 * phone can offer six filters instead of the whole list.
 *
 * The families are a navigation aid proposed for review by the clinic's licensed
 * psychologists; see docs/clinical-speciality-review.md. A phrase whose family
 * has not been agreed is shown under «در حال بررسی» rather than guessed, and the
 * test next to this file refuses to pass if any area of expertise is unmapped.
 */

export type SpecialityFamily =
  | 'individual'
  | 'couples-family'
  | 'child-adolescent'
  | 'assessment'
  | 'medical'
  | 'specialised';

export const FAMILY_FA: Record<SpecialityFamily, string> = {
  individual: 'فردی و روان‌درمانی',
  'couples-family': 'زوج و خانواده',
  'child-adolescent': 'کودک و نوجوان',
  assessment: 'سنجش و استعدادیابی',
  medical: 'پزشکی و انکولوژی',
  specialised: 'رویکردهای تخصصی',
};

export const FAMILY_ORDER: SpecialityFamily[] = [
  'individual',
  'couples-family',
  'child-adolescent',
  'assessment',
  'medical',
  'specialised',
];

/**
 * The reason each phrase sits in its family, as one short line. This is the text
 * a reviewer reads first, so it says what the phrase is rather than what it is not.
 */
export const FAMILY_RATIONALE: Record<SpecialityFamily, string> = {
  individual: 'Work with one adult: individual counselling and psychotherapy, including health psychology.',
  'couples-family': 'Work with a relationship: couples, family, and pre-marriage counselling.',
  'child-adolescent': 'Work with a child or a teenager, in Iran or abroad.',
  assessment: 'Assessment and identification rather than ongoing therapy.',
  medical: 'Medical and supportive-oncology care, where the colleague is a physician.',
  specialised: 'A named technique or scope (neurotherapy, hypnotherapy, sex therapy, education, cross-border practice).',
};

const RAW_MAP: Record<string, SpecialityFamily> = {
  // Work with one adult.
  'مشاوره فردی': 'individual',
  'مشاوره بالینی': 'individual',
  'روان‌درمانگر فردی': 'individual',
  'روان‌درمانی فردی': 'individual',
  'روان‌شناسی سلامت': 'individual',
  'سوگ و فقدان': 'individual',
  'اضطراب و استرس': 'individual',

  // Work with a relationship.
  'مشاوره خانواده': 'couples-family',
  'خانواده': 'couples-family',
  'خانواده درمانی': 'couples-family',
  'زوج درمانی': 'couples-family',
  'زوج درمانگر': 'couples-family',
  'مشاوره پیش از ازدواج': 'couples-family',

  // Work with a child or a teenager.
  'مشاوره کودک': 'child-adolescent',
  'مشاوره کودک و نوجوان': 'child-adolescent',
  'مشاوره نوجوان': 'child-adolescent',
  'مشاوره بالینی کودک و نوجوان': 'child-adolescent',
  'مشاوره فردی کودک و نوجوان': 'child-adolescent',
  'مشاوره کودک و نوجوان در ایران و آمریکا': 'child-adolescent',

  // Assessment rather than therapy.
  'استعدادیابی': 'assessment',
  'سنجش و ارزیابی کودک و نوجوان': 'assessment',

  // Physicians and oncology support.
  'روان‌پزشکی': 'medical',
  'طب حمایتی و تسکینی سرطان': 'medical',
  'سایکوآنکولوژی': 'medical',
  'سایکوانکولوژی': 'medical',
  'سایکوانکولوژیست': 'medical',
  'سایکوانکولوژی (روان‌شناسی سرطان)': 'medical',

  // A named technique or scope.
  'نوروتراپی': 'specialised',
  'هیپنوتراپی': 'specialised',
  'سکستراپ': 'specialised',
  'مشاوره تحصیلی': 'specialised',
  'مشاوره فردی در ایران و کانادا': 'specialised',
};

/*
 * A phrase is looked up after removing the characters that carry no meaning to a
 * reader but do to a string: the zero-width joiner (which Persian uses in place
 * of a space), the Arabic yeh and kaf (which an Arabic keyboard writes instead
 * of a Persian one), the tatweel and extra spaces. The card still prints the
 * source phrase untouched.
 */
export function normalizePhrase(phrase: string): string {
  return phrase
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, ' ')
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, '');
}

const MAP: Record<string, SpecialityFamily> = Object.fromEntries(
  Object.entries(RAW_MAP).map(([phrase, family]) => [normalizePhrase(phrase), family]),
);

/** The family a phrase belongs to, or null while it is still awaiting review. */
export function familyOf(phrase: string): SpecialityFamily | null {
  return MAP[normalizePhrase(phrase)] ?? null;
}

/** Every phrase this file knows, so a test can compare it with the records. */
export const MAPPED_PHRASES: string[] = Object.keys(RAW_MAP);
