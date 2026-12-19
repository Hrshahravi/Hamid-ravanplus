/*
 * The directory's specialty filters: one canonical taxonomy.
 *
 * The clinic's own page states each colleague's areas of expertise in its own
 * words — 32 different phrases across the therapists, several of which are the
 * same specialty written differently ("سایکوآنکولوژی" with and without a
 * zero-width joiner, "زوج درمانی" and "زوج درمانگر", "روان‌درمانی فردی" and
 * "روان‌درمانگر فردی"). Printing one chip per phrase therefore showed two
 * chips that read the same and split one specialty's colleagues across them.
 *
 * This file maps every phrase the clinic states to ONE canonical filter. It is
 * a navigation taxonomy: nothing is renamed on a card or a profile, where the
 * source phrase is still printed as the page writes it. No colleague is moved to
 * a specialty the page does not state for them, and no area is dropped: a test
 * fails if a phrase the records state is unmapped, or if a phrase is mapped
 * twice.
 *
 * Adding an area for a colleague at the owner's request (see منیره حاتمی in
 * src/data/therapists.ts) means adding its phrase here too, so the filter
 * exists and finds her.
 */

import { normalizePhrase } from './specialityGroups';

export interface CanonicalSpecialty {
  /** A stable key, used in state and in tests. */
  id: string;
  /** The filter's label in Persian. */
  labelFa: string;
  /** The filter's label in English. */
  labelEn: string;
  /** The phrases exactly as the clinic's page states them, as written. */
  phrasesFa: string[];
}

export const CANONICAL_SPECIALTIES: CanonicalSpecialty[] = [
  {
    id: 'individual',
    labelFa: 'مشاوره فردی و روان‌درمانی فردی',
    labelEn: 'Individual counselling & psychotherapy',
    phrasesFa: [
      'مشاوره فردی',
      'مشاوره فردی در ایران و کانادا',
      'روان‌درمانی فردی',
      'روان‌درمانگر فردی',
    ],
  },
  {
    id: 'clinical',
    labelFa: 'مشاوره بالینی',
    labelEn: 'Clinical counselling',
    phrasesFa: ['مشاوره بالینی'],
  },
  {
    id: 'couples',
    labelFa: 'زوج‌درمانی و زوج‌درمانگر',
    labelEn: 'Couple therapy',
    phrasesFa: ['زوج درمانی', 'زوج درمانگر'],
  },
  {
    id: 'family',
    labelFa: 'خانواده‌درمانی و مشاورهٔ خانواده',
    labelEn: 'Family therapy & counselling',
    phrasesFa: ['مشاوره خانواده', 'خانواده درمانی', 'خانواده'],
  },
  {
    id: 'premarital',
    labelFa: 'مشاورهٔ پیش از ازدواج',
    labelEn: 'Pre-marital counselling',
    phrasesFa: ['مشاوره پیش از ازدواج'],
  },
  {
    id: 'child',
    labelFa: 'کودک و نوجوان',
    labelEn: 'Child & adolescent',
    phrasesFa: [
      'مشاوره کودک و نوجوان',
      'مشاوره کودک',
      'مشاوره نوجوان',
      'مشاوره بالینی کودک و نوجوان',
      'مشاوره فردی کودک و نوجوان',
      'مشاوره کودک و نوجوان در ایران و آمریکا',
    ],
  },
  {
    id: 'assessment',
    labelFa: 'سنجش و استعدادیابی',
    labelEn: 'Assessment & giftedness',
    phrasesFa: ['استعدادیابی', 'سنجش و ارزیابی کودک و نوجوان'],
  },
  {
    id: 'academic',
    labelFa: 'مشاورهٔ تحصیلی',
    labelEn: 'Academic counselling',
    phrasesFa: ['مشاوره تحصیلی'],
  },
  {
    id: 'health',
    labelFa: 'روان‌شناسی سلامت',
    labelEn: 'Health psychology',
    phrasesFa: ['روان‌شناسی سلامت'],
  },
  {
    id: 'psychiatry',
    labelFa: 'روان‌پزشکی',
    labelEn: 'Psychiatry',
    phrasesFa: ['روان‌پزشکی'],
  },
  {
    id: 'palliative',
    labelFa: 'طب حمایتی و تسکینی سرطان',
    labelEn: 'Supportive & palliative cancer care',
    phrasesFa: ['طب حمایتی و تسکینی سرطان'],
  },
  {
    id: 'oncology',
    labelFa: 'سایکوانکولوژی',
    labelEn: 'Psycho-oncology',
    phrasesFa: [
      'سایکوانکولوژی',
      'سایکوآنکولوژی',
      'سایکوانکولوژیست',
      'سایکوانکولوژی (روان‌شناسی سرطان)',
    ],
  },
  {
    id: 'neurotherapy',
    labelFa: 'نوروتراپی',
    labelEn: 'Neurotherapy',
    phrasesFa: ['نوروتراپی'],
  },
  {
    id: 'hypnotherapy',
    labelFa: 'هیپنوتراپی',
    labelEn: 'Hypnotherapy',
    phrasesFa: ['هیپنوتراپی'],
  },
  {
    id: 'sex-therapy',
    labelFa: 'سکستراپ',
    labelEn: 'Sex therapy (Sextherapy)',
    phrasesFa: ['سکستراپ'],
  },
  {
    id: 'grief',
    labelFa: 'سوگ و فقدان',
    labelEn: 'Grief & loss',
    phrasesFa: ['سوگ و فقدان'],
  },
  {
    id: 'anxiety',
    labelFa: 'اضطراب و استرس',
    labelEn: 'Anxiety & stress',
    phrasesFa: ['اضطراب و استرس'],
  },
  {
    id: 'legal-family',
    labelFa: 'مشاورهٔ حقوق خانواده',
    labelEn: 'Legal family counselling',
    phrasesFa: ['مشاوره حقوق خانواده'],
  },
];

const BY_ID: Record<string, CanonicalSpecialty> = Object.fromEntries(
  CANONICAL_SPECIALTIES.map((specialty) => [specialty.id, specialty]),
);

/*
 * A phrase is looked up after normalization, because the zero-width joiner, the
 * Arabic yeh and kaf and extra spaces differ between keyboards while reading
 * as the same phrase. Two phrases that normalize alike may sit in one specialty
 * (سایکوآنکولوژی and سایکوانکولوژی are one specialty) but never in two.
 */
const BY_PHRASE = new Map<string, CanonicalSpecialty>();
for (const specialty of CANONICAL_SPECIALTIES) {
  for (const phrase of specialty.phrasesFa) {
    const key = normalizePhrase(phrase);
    const taken = BY_PHRASE.get(key);
    if (taken && taken.id !== specialty.id) {
      throw new Error(`«${phrase}» is in both ${taken.id} and ${specialty.id}`);
    }
    BY_PHRASE.set(key, specialty);
  }
}

/** The canonical filter a phrase belongs to, or null when it is unmapped. */
export function specialtyOf(phrase: string): CanonicalSpecialty | null {
  return BY_PHRASE.get(normalizePhrase(phrase)) ?? null;
}

/** The canonical filters a colleague belongs to, in taxonomy order. */
export function specialtiesFor(therapist: { specialtiesFa: string[] }): string[] {
  const ids = new Set<string>();
  for (const phrase of therapist.specialtiesFa) {
    const specialty = specialtyOf(phrase);
    if (specialty) ids.add(specialty.id);
  }
  return CANONICAL_SPECIALTIES.filter((specialty) => ids.has(specialty.id)).map(
    (specialty) => specialty.id,
  );
}

/** The filters offered for a list: only those at least one colleague belongs to. */
export function filtersFor(therapists: readonly { specialtiesFa: string[] }[]): CanonicalSpecialty[] {
  const offered = new Set<string>();
  for (const therapist of therapists) {
    for (const id of specialtiesFor(therapist)) offered.add(id);
  }
  return CANONICAL_SPECIALTIES.filter((specialty) => offered.has(specialty.id));
}

/** The filter's label in the visitor's language. */
export function specialtyLabel(id: string, fa: boolean): string {
  const specialty = BY_ID[id];
  if (!specialty) return '';
  return fa ? specialty.labelFa : specialty.labelEn;
}

/** Every phrase this file knows, so a test can compare it with the records. */
export const MAPPED_PHRASES: string[] = CANONICAL_SPECIALTIES.flatMap(
  (specialty) => specialty.phrasesFa,
);
