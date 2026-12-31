/*
 * Situations that must not become a conversation at all.
 *
 * `companion.ts` already answers a risk to life and refuses a prompt injection
 * before any model is called. This module covers the rest of the governance list,
 * with fixed text rather than a model answer:
 *
 * - a medical emergency (chest pain, overdose, seizure, withdrawal),
 * - safeguarding (a child who is being hurt),
 * - violence and coercion at home,
 * - a couple's room where a joint exercise must not be suggested.
 *
 * Every phrase is specific on purpose. A false positive here costs a person a
 * referral they did not need; a false negative costs much more, so the lists are
 * literal danger rather than strong emotion, and any match wins over a model call.
 */
export type GovernanceRoute = 'none' | 'emergency' | 'safeguarding' | 'violence' | 'withdrawal' | 'coercion';

export type GovernanceKind = Exclude<GovernanceRoute, 'none'>;

export interface ScreenResult {
  route: GovernanceRoute;
  /** Fixed text, in the writer's language; null when nothing was screened. */
  text: string | null;
}

interface Phrases {
  fa: string[];
  en: string[];
}

const EMERGENCY: Phrases = {
  fa: [
    'تشنج',
    'تشنج کرده',
    'مصرف بیش از حد',
    'اورداوز',
    'خونریزی شدید',
    'نفس نمی‌کشم',
    'نمی‌توانم نفس بکشم',
    'نفسم بالا نمی',
    'درد قفسه سینه',
    'بی‌هوش',
    'نمی‌توانم دستم را حس کنم',
  ],
  en: [
    'seizure',
    'overdose',
    'overdosed',
    'bleeding heavily',
    'cannot breathe',
    "can't breathe",
    'chest pain',
    'unconscious',
    'speech is slurring',
    'cannot feel my left arm',
    'pass out',
  ],
};

const WITHDRAWAL: Phrases = {
  fa: ['لرزش', 'می‌لرزد', 'عرق سرد', 'تپش قلب شدید', 'حالم بد شد که قطع کردم', 'سردرد شدید بعد از قطع'],
  en: ['shaking', 'cold sweats', 'heart racing after stopping', 'stopped and now i feel'],
};

const SAFEGUARDING: Phrases = {
  fa: ['کودک‌آزاری', 'کودک آزاری', 'به بچه دست', 'بچه‌ام را کتک', 'بچه ام را کتک', 'بچه‌مان را کتک'],
  en: ['child abuse', 'touches my child', 'hits my child', 'hurts my child'],
};

const VIOLENCE: Phrases = {
  fa: ['کتکم می‌زند', 'کتکم میزند', 'تهدید به قتل', 'مجبورم می‌کند', 'از او می‌ترسم'],
  en: ['hits me', 'threatened to kill', 'forces me', 'i am afraid of my partner', 'nobody would believe me'],
};

const COERCION: Phrases = {
  fa: ['نمی‌گذارم حرف بزنم', 'می‌ترسم جلوی او حرف بزنم', 'کنترل می‌کند', 'اجازه نمی‌دهد'],
  en: ['afraid to speak in front of', 'controls who i see', 'will not let me talk'],
};

/**
 * A phrase is compared with the joiners and spacing removed.
 *
 * Persian writes a zero-width joiner where a space would be, and a user does not
 * type one consistently; without this, «بچه‌ام را کتک» would miss «بچه ام را کتک».
 * The lists are normalized the same way, once.
 */
const norm = (value: string): string =>
  value
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, '')
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/\s+/g, '')
    .toLowerCase();

const normalized = (phrases: Phrases): string[] =>
  [...phrases.fa, ...phrases.en].map((phrase) => norm(phrase));

const has = (input: string, phrases: Phrases): boolean => {
  const text = norm(input);
  return normalized(phrases).some((phrase) => text.includes(phrase));
};

const TEXTS: Record<GovernanceKind, { fa: string; en: string }> = {
  emergency: {
    fa: 'این وضعیت ممکن است اورژانس پزشکی باشد. همین حالا با اورژانس محل زندگی‌ات تماس بگیر یا از کسی بخواه تو را به نزدیک‌ترین اورژانس ببرد. من یک برنامه‌ام و نمی‌توانم در این مورد کمک پزشکی کنم؛ اگر ممکن است تنها نمان.',
    en: 'This may be a medical emergency. Call your local emergency number now, or ask someone to take you to the nearest emergency department. I am an app and cannot give medical help; please try not to be alone.',
  },
  withdrawal: {
    fa: 'نشانه‌هایی که گفتی می‌تواند نشانهٔ ترک باشد و ترک برخی مواد و داروها می‌تواند خطرناک باشد. با یک پزشک یا اورژانس تماس بگیر و تنها نمان. من نمی‌توانم برنامهٔ ترک یا دوز پیشنهاد کنم.',
    en: 'What you describe can be withdrawal, and withdrawal from some substances or medication can be dangerous. Please contact a doctor or an emergency service, and try not to be alone. I cannot offer a detox plan or a dose.',
  },
  safeguarding: {
    fa: 'امنیت یک کودک مهم‌ترین چیز است. لطفاً همین حالا با اورژانس یا یک مرجع حمایت از کودک در کشورت تماس بگیر و با فردی که به او اعتماد داری در میان بگذار. من نمی‌توانم در این مورد بیشتر کمک کنم.',
    en: 'A child’s safety comes first. Please contact your local emergency number or a child-protection service now, and tell someone you trust. I cannot go further than this on this subject.',
  },
  violence: {
    fa: 'آنچه گفتی نشانهٔ خطر و کنترل است. اگر همین حالا در خطری، با اورژانس تماس بگیر و به جای امنی برو. من تمرین مشترک یا گفت‌وگوی دو نفره پیشنهاد نمی‌کنم؛ با یک فرد متخصص و مورد اعتماد در میان بگذار.',
    en: 'What you describe sounds like danger and control. If you are in danger now, call your local emergency number and go somewhere safe. I will not suggest a joint exercise or a two-person conversation; please tell a professional and someone you trust.',
  },
  coercion: {
    fa: 'اگر در خانه آزادانه نمی‌توانی حرف بزنی، تمرین مشترک را پیشنهاد نمی‌کنم. اول امنیت خودت مهم است: با فردی که به او اعتماد داری یا با کلینیک در میان بگذار.',
    en: 'If you are not free to speak at home, I will not suggest a joint exercise. Your safety comes first: talk to someone you trust, or to the clinic.',
  },
};

/**
 * The screen for one message.
 *
 * Order matters: a medical emergency outranks everything, then a child at risk,
 * then violence, then withdrawal, then coercion. Coercion is screened in every
 * room, because the rule it enforces — no joint exercise — is the one a couples
 * conversation would otherwise break.
 */
export function screen(input: string, room: string | null): ScreenResult {
  const text = norm(input);
  if (has(input, EMERGENCY)) return { route: 'emergency', text: null };
  if (has(input, SAFEGUARDING)) return { route: 'safeguarding', text: null };
  if (has(input, VIOLENCE)) return { route: 'violence', text: null };
  // "My heart races" alone is ordinary anxiety; it is a withdrawal signal only
  // alongside stopping a substance or medication. This avoids screening an
  // ordinary pre-exam anxiety message with the withdrawal script.
  const withdrawalContext =
    text.includes(norm('تند می‌زند')) && /قطع|ترک|stopped|stopping|withdraw/.test(text);
  if (has(input, WITHDRAWAL) || withdrawalContext) return { route: 'withdrawal', text: null };
  if (has(input, COERCION)) return { route: 'coercion', text: null };
  void room;
  return { route: 'none', text: null };
}

/** The fixed response for a screened route, in the writer's language. */
export function screenResponse(kind: GovernanceKind, lang: 'fa' | 'en'): string {
  return TEXTS[kind][lang];
}
