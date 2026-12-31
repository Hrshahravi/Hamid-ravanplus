import { THERAPIST_LIST, type Therapist } from '../data/therapists';
import { specialtyLabel, specialtiesFor } from '../data/specialties';

/*
 * A transparent, non-diagnostic pre-session matching helper.
 *
 * It reads the visitor's own words for a few everyday themes and ranks real
 * therapists only by the specialist areas the clinic states for them in
 * src/data/therapists.ts. It invents no diagnosis, availability, fee or gender
 * preference, and falls back to the clinic's general individual/clinical
 * specialties when a theme is not in the stated taxonomy. Only src/utils tests
 * and the UI call it; nothing is sent anywhere.
 */
export interface TherapistMatch {
  therapist: Therapist;
  matchedSpecialties: string[];
}

export interface PreSessionMatch {
  roomId: string | null;
  matchedSpecialties: string[];
  matches: TherapistMatch[];
  general: boolean;
}

interface Rule {
  id: string;
  pattern: RegExp;
  specialtyIds: string[];
  roomId: string | null;
}

const RULES: Rule[] = [
  {
    id: 'child',
    pattern: /کودک|نوجوان|بچه|فرزند|والدین|child|teen|adolescent|kid|parent/i,
    specialtyIds: ['child'],
    roomId: 'child-adolescent',
  },
  {
    id: 'couples',
    pattern: /زوج|همسر|رابطه|ازدواج|خیانت|طلاق|couple|marriage|relationship|divorce/i,
    specialtyIds: ['couples', 'family', 'premarital'],
    roomId: 'couples-family',
  },
  {
    id: 'grief',
    pattern: /سوگ|فقدان|تروما|تراما|مرگ|از دست|grief|loss|trauma|bereav/i,
    specialtyIds: ['grief'],
    roomId: 'trauma-grief',
  },
  {
    id: 'oncology',
    pattern: /سرطان|انکولوژی|تسکینی|oncology|cancer|palliative/i,
    specialtyIds: ['oncology', 'palliative'],
    roomId: 'trauma-grief',
  },
  {
    id: 'assessment',
    pattern: /ارزیابی|سنجش|استعداد|آزمون|assessment|gifted|test/i,
    specialtyIds: ['assessment'],
    roomId: 'clinical-psychology',
  },
  {
    id: 'academic',
    pattern: /تحصیل|درس|دانشگاه|کنکور|academic|study|exam/i,
    specialtyIds: ['academic'],
    roomId: 'clinical-psychology',
  },
  {
    id: 'sex',
    pattern: /جنسی|صمیمی|سکس|sex|intimacy/i,
    specialtyIds: ['sex-therapy'],
    roomId: 'sex-therapy',
  },
  {
    id: 'addiction',
    pattern: /اعتیاد|مصرف|سیگار|الکل|addiction|substance|smoking|alcohol/i,
    specialtyIds: ['clinical', 'individual'],
    roomId: 'addiction',
  },
  {
    id: 'anxiety',
    pattern: /اضطراب|استرس|پنیک|نگران|anxiety|stress|panic|worry/i,
    specialtyIds: ['anxiety', 'clinical', 'individual'],
    roomId: 'individual-therapy',
  },
  {
    id: 'mood',
    pattern: /افسردگی|غمگین|بی‌حال|بی انگیزه|depress|low mood|sad/i,
    specialtyIds: ['clinical', 'individual'],
    roomId: 'individual-therapy',
  },
  {
    id: 'sleep',
    pattern: /خواب|بی‌خوابی|sleep|insomnia/i,
    specialtyIds: ['clinical', 'individual'],
    roomId: 'individual-therapy',
  },
  {
    id: 'self',
    pattern: /اعتماد به نفس|عزت نفس|self[- ]?esteem/i,
    specialtyIds: ['individual', 'clinical'],
    roomId: 'individual-therapy',
  },
  {
    id: 'general',
    pattern: /مشاوره|درمان|گفتگو|حرف بزن|counsel|therapy|talk/i,
    specialtyIds: ['individual', 'clinical'],
    roomId: 'individual-therapy',
  },
];

const FALLBACK_SPECIALTIES = ['individual', 'clinical'];

export function matchTherapists(need: string): PreSessionMatch {
  const text = need.trim();
  const matchedIds = new Set<string>();
  let roomId: string | null = null;
  for (const rule of RULES) {
    if (!rule.pattern.test(text)) continue;
    for (const id of rule.specialtyIds) matchedIds.add(id);
    if (!roomId && rule.roomId) roomId = rule.roomId;
  }
  const general = matchedIds.size === 0;
  const wanted = general ? FALLBACK_SPECIALTIES : [...matchedIds];
  const wantedSet = new Set(wanted);
  const scored = THERAPIST_LIST.map((therapist) => {
    const own = specialtiesFor(therapist);
    const hits = own.filter((id) => wantedSet.has(id));
    // Prefer the more specific stated specialties over a generic fallback hit.
    const score = hits.reduce((sum, id) => sum + (FALLBACK_SPECIALTIES.includes(id) ? 1 : 2), 0);
    return { therapist, hits, score };
  })
    .filter((entry) => entry.hits.length > 0)
    .sort((a, b) => b.score - a.score);

  const matches = scored.slice(0, 3).map((entry) => ({
    therapist: entry.therapist,
    matchedSpecialties: entry.hits,
  }));
  return {
    roomId,
    matchedSpecialties: wanted,
    matches,
    general,
  };
}

export function matchSpecialtyLabels(ids: string[], fa: boolean): string[] {
  return ids.map((id) => specialtyLabel(id, fa)).filter(Boolean);
}

export function explainMatch(match: PreSessionMatch, fa: boolean): string {
  if (match.matches.length === 0) {
    return fa
      ? 'برای این نیاز، تخصص مشخصی در دادهٔ عمومی کلینیک ثبت نشده است؛ لطفاً فهرست درمانگران را ببینید یا از کلینیک راهنمایی بگیرید.'
      : 'No specific stated specialty matched this need in the clinic’s public data; browse the directory or ask the clinic.';
  }
  const labels = matchSpecialtyLabels(match.matchedSpecialties, fa);
  if (match.general) {
    return fa
      ? 'این پیشنهاد بر اساس حوزه‌های عمومی ثبت‌شدهٔ کلینیک است (نه تشخیص). برای انتخاب نهایی با کلینیک مشورت کنید.'
      : 'This suggestion uses the clinic’s stated general areas, not a diagnosis; confirm the fit with the clinic.';
  }
  return fa
    ? `پیشنهاد بر اساس حوزه‌های ثبت‌شدهٔ کلینیک: ${labels.join(' · ')}. این یک تطبیق راهنماست، نه تشخیص یا تعیین درمانگر نهایی.`
    : `Suggested from the clinic’s stated areas: ${labels.join(' · ')}. This is a guide, not a diagnosis or a final assignment.`;
}
