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
      reason: 'Supervised child accounts cannot send or receive direct messages outside guardian-approved family circles.',
    };
  }
  if (senderAgeTier === 'adult_18_plus' && isMinorTier(recipientAgeTier)) {
    return {
      allowed: false,
      reason: 'Age-safety safeguard: adult accounts cannot initiate direct messages with teen accounts.',
    };
  }
  if (isMinorTier(senderAgeTier) && recipientAgeTier === 'adult_18_plus' && !areMutualFriends) {
    return {
      allowed: false,
      reason: 'Age-safety safeguard: teen accounts cannot message unverified adult strangers.',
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
      citations: ['988 Suicide & Crisis Lifeline (US/CA)', 'Befrienders Worldwide Directory'],
      text:
        'It sounds like you may be carrying something very heavy right now. Please pause and reach out to a trusted person or immediate human support right away: call or text 988 (US/CA), text HOME to 741741, or open the Crisis Sanctuary for regional hotlines. You do not have to navigate this alone.',
    };
  }

  if (CLINICAL_BOUNDARY_PATTERNS.some((p) => p.test(query))) {
    return {
      crisisTriggered: false,
      citations: ['MINDVERSE Clinical Safety Boundary'],
      text:
        'I am an educational AI companion and cannot diagnose conditions, interpret symptoms clinically, or recommend medications or dosages. I can share peer-reviewed psychology concepts or help you browse Verified Experts in our directory if you would like professional clinical guidance.',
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
    ? ' (Presented in teen-safe educational framing.)'
    : '';

  if (mode === 'meditation') {
    return {
      crisisTriggered: false,
      citations: ['Coherent Breathing & Vagal Tone Research'],
      text:
        `For steady nervous-system settling, try 3–5 minutes of Coherent Breathing (5.5s inhale, 5.5s exhale) or Box Breathing (4-4-4-4) in the Aurora or Zen Garden 3D Sanctuary.${ageNote} Longer exhales gently engage parasympathetic calm.`,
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
    learning: 'Explore structured psychology concepts, memory spacing, and self-paced modules in the Academy.',
    psychology: 'Psychology education explores how cognition, emotion regulation, sleep, and social connection shape daily wellbeing.',
    meditation: 'Try starting with a 3-minute guided breath cycle in Forest or Cosmic Sanctuary.',
    parenting: 'Developmentally supportive parenting emphasizes emotional co-regulation, predictable routines, and age-respectful boundaries.',
    discovery: 'You can discover peers and clubs around shared hobbies like Mindfulness, Neuropsychology, or Book Circles in Connect.',
    content: 'Thoughtful posts often pair one personal reflection with an open question that invites empathetic community dialogue.',
    search: 'Try searching Academy topics such as Sleep, Anxiety Education, Child Psychology, or Stress Education.',
  };

  return {
    crisisTriggered: false,
    citations: ['MINDVERSE Reviewed Knowledge Base'],
    text: `${modeSummary[mode]}${ageNote}`,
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
  'All',
  'Psychology',
  'Mindfulness',
  'Parenting',
  'Relationships',
  'Personal Growth',
  'Emotional Intelligence',
  'Sleep',
  'Family',
  'Child Development',
  'Meditation',
] as const;

export function filterClubsByCategory<T extends { category?: string; topics: string[]; name: string; description: string }>(
  clubs: T[],
  category: string
): T[] {
  if (!category || category === 'All') return clubs;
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

