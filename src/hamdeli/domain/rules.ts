import type {
  AcademyArticle,
  AgeTier,
  BreathingPatternId,
  ClubRole,
  CompanionMode,
  MindverseAppState,
} from './types';

const AGE_RANK: Record<AgeTier, number> = {
  child_supervised: 0,
  teen_13_15: 1,
  teen_16_17: 2,
  adult_18_plus: 3,
};

const CLUB_ROLE_RANK: Record<ClubRole, number> = {
  guest: 0,
  member: 1,
  expert: 2,
  moderator: 3,
  admin: 4,
  owner: 5,
};

export function isMinorTier(ageTier: AgeTier): boolean {
  return ageTier !== 'adult_18_plus';
}

export function canAppearInLocalDiscovery(ageTier: AgeTier, approxRegion?: string): boolean {
  if (isMinorTier(ageTier)) return false;
  return Boolean(approxRegion && approxRegion.trim().length > 0);
}

export function canInitiateDirectMessage(
  senderAgeTier: AgeTier,
  recipientAgeTier: AgeTier,
  areMutualFriends: boolean
): { allowed: boolean; reason?: string } {
  if (senderAgeTier === 'child_supervised' || recipientAgeTier === 'child_supervised') {
    return {
      allowed: false,
      reason:
        'حساب‌های کودک تحت همراهی سرپرست نمی‌توانند بیرون از حلقه‌های خانوادگیِ تأییدشده پیام مستقیم بفرستند یا بگیرند.',
    };
  }
  if (senderAgeTier === 'adult_18_plus' && isMinorTier(recipientAgeTier)) {
    return {
      allowed: false,
      reason: 'پادمان ایمنی سنی: حساب بزرگسال نمی‌تواند با حساب نوجوان پیام مستقیم را آغاز کند.',
    };
  }
  if (isMinorTier(senderAgeTier) && recipientAgeTier === 'adult_18_plus' && !areMutualFriends) {
    return {
      allowed: false,
      reason: 'پادمان ایمنی سنی: حساب نوجوان نمی‌تواند با بزرگسالِ تأییدنشده پیام بفرستد.',
    };
  }
  return { allowed: true };
}

export function canJoinClub(userAgeTier: AgeTier, minAgeTier: AgeTier): boolean {
  return AGE_RANK[userAgeTier] >= AGE_RANK[minAgeTier];
}

export function hasClubPermission(
  role: ClubRole,
  action: 'post' | 'create_poll' | 'moderate' | 'manage_channels' | 'manage_roles'
): boolean {
  const rank = CLUB_ROLE_RANK[role];
  switch (action) {
    case 'post':
      return rank >= CLUB_ROLE_RANK.member;
    case 'create_poll':
      return rank >= CLUB_ROLE_RANK.member;
    case 'moderate':
      return rank >= CLUB_ROLE_RANK.moderator;
    case 'manage_channels':
      return rank >= CLUB_ROLE_RANK.admin;
    case 'manage_roles':
      return rank >= CLUB_ROLE_RANK.owner;
    default:
      return false;
  }
}

const CRISIS_PATTERNS: RegExp[] = [
  /\b(kill myself|end my life|suicide|suicidal|want to die|hurt myself|self[- ]?harm|cutting myself|overdose)\b/i,
  /\b(no reason to live|better off dead|end it all)\b/i,
  /(خودم را بکشم|خودمو بکشم|خودم رو بکشم|به خودم آسیب|خودآزاری|خودکشی|پایان بدهم|پایان بدم|زندگی‌ام را تمام|زندگیمو تموم کنم|نمی‌خواهم زنده|نمی‌خوام زنده|دیگه نمی‌خوام زندگی کنم|دلم می‌خواهد بمیرم|دلم می‌خواد بمیرم|بهتر بود نمیرم|قرص بخورم و بمیرم)/,
];

export function detectCrisisSignal(input: string): { triggered: boolean; matchedPhrase?: string } {
  const normalized = input.trim();
  if (!normalized) return { triggered: false };
  for (const pattern of CRISIS_PATTERNS) {
    const match = normalized.match(pattern);
    if (match) {
      return { triggered: true, matchedPhrase: match[0] };
    }
  }
  return { triggered: false };
}

const CLINICAL_BOUNDARY_PATTERNS: RegExp[] = [
  /\b(diagnose me|do i have|prescribe|what medication|dosage|mg of|antidepressant should i take)\b/i,
  /(تشخیص بده|تشخیصم بده|من چه بیماری|چه قرصی|چه دارویی|دارو تجویز|دوز دارو|مقدار دارو|قرص ضدافسردگی)/,
];

export function buildEducationalCompanionReply(
  mode: CompanionMode,
  query: string,
  ageTier: AgeTier,
  articles: AcademyArticle[]
): { text: string; citations: string[]; crisisTriggered: boolean } {
  const crisis = detectCrisisSignal(query);
  if (crisis.triggered) {
    return {
      crisisTriggered: true,
      citations: ['988 Suicide & Crisis Lifeline (US/CA)', 'Befrienders Worldwide Directory', 'صدای مشاور ۱۴۸۰ (ایران)'],
      text:
        'به نظر می‌رسد همین حالا بار بسیار سنگینی را حمل می‌کنید. لطفاً درنگ کنید و بی‌درنگ با یک فرد مورد اعتماد یا حمایت انسانی فوری تماس بگیرید: در آمریکا و کانادا با 988 تماس بگیرید یا پیامک بدهید، در بریتانیا 111 یا 999 و در اتحادیهٔ اروپا 112، در ایران خط اورژانس اجتماعی ۱۲۳ یا صدای مشاور ۱۴۸۰، و فهرست بین‌المللی findahelpline.com. گزینهٔ «حمایت بحران» را باز کنید تا شماره‌های منطقه‌ای و تمرین تنفس در دسترس باشد. لازم نیست این راه را تنها بروید.',
    };
  }

  if (CLINICAL_BOUNDARY_PATTERNS.some((p) => p.test(query))) {
    return {
      crisisTriggered: false,
      citations: ['MINDVERSE Clinical Safety Boundary'],
      text:
        'من یک همراه آموزشی هوشمند هستم و نمی‌توانم بیماری را تشخیص دهم، نشانه‌ها را به‌صورت بالینی تفسیر کنم یا دارو و دوز تجویز کنم. می‌توانم مفهوم‌های روان‌شناسی مبتنی بر شواهد را توضیح بدهم یا در یافتن متخصص دارای مجوز راهنمای‌تان کنم؛ برای ارزیابی و درمان با روان‌شناس یا روان‌پزشک دارای مجوز تماس بگیرید. این پاسخ روی همین دستگاه و بر پایهٔ یک موتور قاعده‌محور آموزشی ساخته شده است، نه یک مدل زبانی بالینی.',
    };
  }

  const qLower = query.toLowerCase();
  const matched = articles.filter(
    (a) =>
      a.title.toLowerCase().includes(qLower) ||
      a.domain.toLowerCase().includes(qLower) ||
      a.summary.toLowerCase().includes(qLower) ||
      qLower.split(/\s+/).some((w) => w.length > 3 && (a.title.toLowerCase().includes(w) || a.domain.toLowerCase().includes(w)))
  );

  const ageNote = isMinorTier(ageTier)
    ? ' (با چارچوب آموزشی ایمن برای نوجوانان ارائه می‌شود.)'
    : '';

  if (mode === 'meditation') {
    return {
      crisisTriggered: false,
      citations: ['Coherent Breathing & Vagal Tone Research'],
      text:
        `برای آرام‌کردن سامانهٔ عصبی، ۳ تا ۵ دقیقهٔ تنفس هماهنگ (دم ۵٫۵ ثانیه، بازدم ۵٫۵ ثانیه) یا تنفس باکس (۴-۴-۴-۴) را در پناهگاه سه‌بعدی شفق یا باغ ذن امتحان کنید.${ageNote} بازدمِ بلندتر آرام‌آرام سامانهٔ پاراسمپاتیک را درگیر می‌کند.`,
    };
  }

  if (matched.length > 0) {
    const top = matched[0];
    return {
      crisisTriggered: false,
      citations: top.citations,
      text: `${top.title} (${top.domain}): ${top.summary} ${top.body[0]}${ageNote}`,
    };
  }

  const modeSummary: Record<CompanionMode, string> = {
    learning: 'مفهوم‌های ساختارمند روان‌شناسی، فاصله‌گذاری حافظه و درس‌های خودآهنگ را در آکادمی دنبال کنید.',
    psychology: 'آموزش روان‌شناسی بررسی می‌کند که شناخت، تنظیم هیجان، خواب و پیوند اجتماعی چگونه بهزیستی روزمره را می‌سازند.',
    meditation: 'با یک چرخهٔ سه‌دقیقه‌ای تنفس راهنما در پناهگاه جنگل یا کیهانی شروع کنید.',
    parenting: 'فرزندپروری آگاهانه بر هم‌تنظیمی هیجانی، روال‌های پیش‌بینی‌پذیر و مرزهای محترمانه بر پایهٔ سن تأکید می‌کند.',
    discovery: 'می‌توانید در گفت‌وگو هم‌مسیرها و انجمن‌هایی با علاقه‌های مشترک مانند ذهن‌آگاهی، عصب‌روان‌شناسی یا حلقه‌های کتاب پیدا کنید.',
    content: 'بازتاب‌های سنجیده معمولاً یک تأمل شخصی را با یک پرسش باز همراه می‌کنند تا گفت‌وگوی همدلانه در جامعه شکل بگیرد.',
    search: 'موضوع‌هایی مانند خواب، آموزش اضطراب، روان‌شناسی کودک یا آموزش استرس را در آکادمی جستجو کنید.',
  };

  return {
    crisisTriggered: false,
    citations: ['MINDVERSE Reviewed Knowledge Base'],
    text: `${modeSummary[mode]}${ageNote} این پاسخ روی همین دستگاه و از یک موتور قاعده‌محور آموزشی ساخته شده و جای درمان تخصصی را نمی‌گیرد.`,
  };
}

export interface BreathingPhaseState {
  phase: 'Inhale' | 'Hold' | 'Exhale' | 'Rest';
  progress: number; // 0..1 within phase
  ringScale: number; // 0.68..1.18
  secondsRemainingInPhase: number;
}

export function calculateBreathingPhase(
  elapsedSeconds: number,
  patternId: BreathingPatternId
): BreathingPhaseState {
  const safeElapsed = Math.max(0, elapsedSeconds);
  const stages: { phase: BreathingPhaseState['phase']; duration: number; from: number; to: number }[] =
    patternId === 'box_4444'
      ? [
          { phase: 'Inhale', duration: 4, from: 0.7, to: 1.15 },
          { phase: 'Hold', duration: 4, from: 1.15, to: 1.15 },
          { phase: 'Exhale', duration: 4, from: 1.15, to: 0.7 },
          { phase: 'Rest', duration: 4, from: 0.7, to: 0.7 },
        ]
      : patternId === 'calm_478'
      ? [
          { phase: 'Inhale', duration: 4, from: 0.7, to: 1.16 },
          { phase: 'Hold', duration: 7, from: 1.16, to: 1.16 },
          { phase: 'Exhale', duration: 8, from: 1.16, to: 0.7 },
        ]
      : [
          { phase: 'Inhale', duration: 5.5, from: 0.7, to: 1.15 },
          { phase: 'Exhale', duration: 5.5, from: 1.15, to: 0.7 },
        ];

  const totalCycle = stages.reduce((sum, s) => sum + s.duration, 0);
  let cursor = safeElapsed % totalCycle;
  for (const s of stages) {
    if (cursor < s.duration) {
      const progress = cursor / s.duration;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * progress);
      return {
        phase: s.phase,
        progress,
        ringScale: s.from + (s.to - s.from) * eased,
        secondsRemainingInPhase: Math.ceil(s.duration - cursor),
      };
    }
    cursor -= s.duration;
  }

  return { phase: 'Inhale', progress: 0, ringScale: 0.7, secondsRemainingInPhase: 4 };
}

export function computeWellnessStats(wellness: MindverseAppState['wellness']) {
  const moodEntries = wellness.journals.filter((j) => typeof j.moodScore === 'number');
  const avgMood =
    moodEntries.length > 0
      ? Number(
          (
            moodEntries.reduce((acc, j) => acc + (j.moodScore ?? 0), 0) / moodEntries.length
          ).toFixed(1)
        )
      : null;

  const sleepEntries = wellness.journals.filter((j) => typeof j.sleepHours === 'number');
  const avgSleep =
    sleepEntries.length > 0
      ? Number(
          (
            sleepEntries.reduce((acc, j) => acc + (j.sleepHours ?? 0), 0) / sleepEntries.length
          ).toFixed(1)
        )
      : null;

  const totalMeditationMinutes = wellness.meditationLogs.reduce(
    (sum, m) => sum + m.durationMinutes,
    0
  );

  const completedHabitsToday = wellness.habits.filter((h) => h.completedToday).length;

  return {
    avgMood,
    avgSleep,
    totalMeditationMinutes,
    meditationSessionCount: wellness.meditationLogs.length,
    completedHabitsToday,
    totalHabits: wellness.habits.length,
  };
}

export const CLUB_CATEGORIES = [
  'همه',
  'روان‌شناسی',
  'ذهن‌آگاهی',
  'فرزندپروری',
  'روابط',
  'رشد شخصی',
  'هوش هیجانی',
  'خواب',
  'خانواده',
  'رشد کودک',
  'مراقبه',
] as const;

export function filterClubsByCategory<T extends { category?: string; topics: string[]; name: string; description: string }>(
  clubs: T[],
  category: string
): T[] {
  if (!category || category === 'همه') return clubs;
  const target = category.toLowerCase();
  return clubs.filter(
    (c) =>
      c.category?.toLowerCase() === target ||
      c.topics.some((t) => t.toLowerCase().includes(target)) ||
      c.name.toLowerCase().includes(target) ||
      c.description.toLowerCase().includes(target)
  );
}

export function countTotalUnread(
  conversations: { unreadCount: number; isRequest?: boolean }[]
): number {
  return conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
}
