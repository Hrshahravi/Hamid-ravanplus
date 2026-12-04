import { CLINICAL_PATHWAYS, MOOD_PRESETS } from '../data/platformsData';
import { MOOD_FA, PATHWAY_FA, UI_STRINGS } from '../i18n/translations';
import {
  AudioRoom,
  ChatMessage,
  ClinicalPathway,
  FriendAction,
  FriendStatus,
  GratitudePost,
  LocaleCode,
  MoodId,
  MoodPreset,
  PathwayCategoryGroup,
  PeerRole,
  ScheduleItem,
  SocialPost,
  SocialPostCategory,
  SpatialDirection,
} from '../types/mindsync';

export interface SpatialCoordinates {
  pan: number; // -1 (left) to +1 (right)
  cutoffHz: number; // brightness/elevation cue
  elevationLabel: string;
  azimuthDeg: number;
}

const DIRECTION_ANGLES: Record<
  SpatialDirection,
  { azimuthDeg: number; elevationLabel: string; cutoffHz: number }
> = {
  front: { azimuthDeg: 0, elevationLabel: 'Horizon · Forward', cutoffHz: 2200 },
  right: { azimuthDeg: 90, elevationLabel: 'Horizon · Right', cutoffHz: 1850 },
  back: { azimuthDeg: 180, elevationLabel: 'Rear · Warm Diffuse', cutoffHz: 1050 },
  left: { azimuthDeg: 270, elevationLabel: 'Horizon · Left', cutoffHz: 1850 },
  above: { azimuthDeg: 0, elevationLabel: 'Zenith · Overhead Canopy', cutoffHz: 3200 },
  below: { azimuthDeg: 180, elevationLabel: 'Nadir · Deep Sub-Resonance', cutoffHz: 780 },
};

export function computeSpatialCoordinates(
  direction: SpatialDirection,
  customAzimuthDeg?: number,
): SpatialCoordinates {
  const preset = DIRECTION_ANGLES[direction];
  const azimuth =
    customAzimuthDeg !== undefined
      ? ((customAzimuthDeg % 360) + 360) % 360
      : preset.azimuthDeg;
  const rad = (azimuth * Math.PI) / 180;
  const pan = Number(Math.sin(rad).toFixed(2));
  return {
    pan,
    cutoffHz: preset.cutoffHz,
    elevationLabel: preset.elevationLabel,
    azimuthDeg: Math.round(azimuth),
  };
}

export function getMoodRecommendation(moodId: MoodId): MoodPreset {
  return MOOD_PRESETS.find((preset) => preset.id === moodId) ?? MOOD_PRESETS[1];
}

export function filterPathways(
  pathways: ClinicalPathway[],
  query: string,
  group: PathwayCategoryGroup,
): ClinicalPathway[] {
  const normalizedQuery = query.trim().toLowerCase();
  return pathways.filter((item) => {
    const matchesGroup = group === 'all' || item.group === group;
    if (!matchesGroup) return false;
    if (!normalizedQuery) return true;
    const fa = PATHWAY_FA[item.id];
    const haystack = [
      item.title,
      item.summary,
      item.groupLabel,
      item.modality,
      ...item.tags,
      ...(fa ? [fa.title, fa.summary, fa.groupLabel, fa.modality] : []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

const CRISIS_PHRASES = [
  'suicide',
  'suicidal',
  'kill myself',
  'end my life',
  'ending my life',
  'want to die',
  'wanna die',
  'self-harm',
  'self harm',
  'hurt myself',
  'harm myself',
  "don't want to live",
  'dont want to live',
  'no reason to live',
  'خودکشی',
  'خودکشي',
  'بمیرم',
  'خودم را بکشم',
  'خودم رو بکشم',
  'آسیب به خودم',
  'به خودم آسیب',
  'نمی‌خواهم زنده',
  'نمیخواهم زنده',
  'دلیلی برای زنده',
];

export function isCrisisText(input: string): boolean {
  const lower = input.toLowerCase();
  return CRISIS_PHRASES.some((phrase) => lower.includes(phrase));
}

export function generateCompanionReply(
  userInput: string,
  moodId: MoodId,
  activePathway?: ClinicalPathway | null,
  lang: LocaleCode = 'en',
): Omit<ChatMessage, 'id' | 'timestamp'> {
  const lower = userInput.toLowerCase();
  const moodPreset = getMoodRecommendation(moodId);
  const isFa = lang === 'fa';

  // Safety first: never answer thoughts of self-harm with a wellness routine.
  if (isCrisisText(userInput)) {
    return {
      sender: 'companion',
      urgent: true,
      text: isFa
        ? 'خوشحالم که این را گفتید. آنچه حس می‌کنید مهم است و همین الان شایسته حمایت یک انسان واقعی هستید. اگر ممکن است طبق این افکار عمل کنید یا در خطرید، لطفاً همین الان با شماره اورژانس محل زندگی‌تان تماس بگیرید. می‌توانید با یک خط بحران در کشورتان (findahelpline.com) یا فردی که به او اعتماد دارید هم صحبت کنید و کنارش بمانید. من یک برنامه هستم، نه متخصص و نه خدمات اورژانس.'
        : 'I am really glad you told me. What you feel matters, and you deserve support from a real person right now. If you might act on these thoughts or you are in danger, please call your local emergency number now. You can also reach a crisis line in your country (findahelpline.com) or someone you trust, and stay with them. I am an app, not a clinician or an emergency service.',
    };
  }

  const isSleep =
    lower.includes('sleep') ||
    lower.includes('insomnia') ||
    lower.includes('night') ||
    lower.includes('tired') ||
    lower.includes('خواب') ||
    lower.includes('بی‌خواب') ||
    lower.includes('شب');

  if (isSleep) {
    return isFa
      ? {
          sender: 'companion',
          text: 'وقتی ذهن دیرهنگام بیدار می‌ماند، معمولاً نگران است موضوع مهمی فراموش شود. بیایید کارهای باز فردا را با خیال راحت بیرون از ذهنتان بگذاریم تا بدنتان آرام بگیرد.',
          suggestedSchedule: {
            title: 'خاموشی نمایشگر و صدای اقیانوس',
            timeSlot: 'امشب · ۲۲:۱۵',
            cadence: 'روزانه',
            category: 'Routine',
          },
        }
      : {
          sender: 'companion',
          text: 'When the mind stays busy late at night, it is usually trying to make sure nothing important gets dropped. Let us park tomorrow’s open loops safely outside your head so your body can settle.',
          suggestedSchedule: {
            title: 'Screen-Off & Deep Ocean Wind-Down',
            timeSlot: 'Tonight · 22:15',
            cadence: 'Daily',
            category: 'Routine',
          },
        };
  }

  const isAnxiety =
    lower.includes('anxious') ||
    lower.includes('panic') ||
    lower.includes('tight') ||
    lower.includes('spiral') ||
    lower.includes('اضطراب') ||
    lower.includes('پانیک') ||
    lower.includes('سینه') ||
    lower.includes('نفس') ||
    lower.includes('افکار');

  if (isAnxiety) {
    return isFa
      ? {
          sender: 'companion',
          text: 'ممنون که این گرفتگی و تنش را بدون جنگیدن با خودتان به زبان آوردید. نیازی نیست همین الان کل هفته را حل کنید—دو دم آرام ۴ ثانیه‌ای و بازدم طولانی ۶ ثانیه‌ای را امتحان کنیم.',
          suggestedSchedule: {
            title: 'ریست ۹۰ ثانیه‌ای آه فیزیولوژیک',
            timeSlot: '۱۵ دقیقه دیگر',
            cadence: 'امروز',
            category: 'Breathing',
          },
        }
      : {
          sender: 'companion',
          text: 'Thank you for naming that tightness rather than fighting through it alone. You do not have to figure out the whole week right now—try two slow 4-second inhales and 6-second exhales while we soften the pace.',
          suggestedSchedule: {
            title: '90-Second Physiological Sigh Reset',
            timeSlot: 'In 15 mins',
            cadence: 'Today',
            category: 'Breathing',
          },
        };
  }

  const isBurnout =
    lower.includes('burnout') ||
    lower.includes('overwhelm') ||
    lower.includes('exhaust') ||
    lower.includes('adhd') ||
    lower.includes('paralysis') ||
    lower.includes('فرسود') ||
    lower.includes('فشار') ||
    lower.includes('خسته') ||
    lower.includes('تمرکز');

  if (isBurnout) {
    return isFa
      ? {
          sender: 'companion',
          text: 'حمل هم‌زمان چندین فشار باعث می‌شود حتی تصمیم‌های کوچک هم سنگین شوند. بیایید افق را به یک قدم واقعی ۱۰ دقیقه‌ای کوچک کنیم و بعدش استراحت کوتاه محافظت‌شده بگذاریم.',
          suggestedSchedule: {
            title: '۱۰ دقیقه تک‌کار + ۵ دقیقه استراحت',
            timeSlot: 'امروز · ۱۵:۳۰',
            cadence: 'روزهای کاری',
            category: 'Routine',
          },
        }
      : {
          sender: 'companion',
          text: 'Carrying too many parallel demands makes even small decisions feel heavy. Let us shrink the horizon to one concrete 10-minute step and protect a real recovery buffer afterward.',
          suggestedSchedule: {
            title: '10-Min Single-Task + 5-Min Unplug',
            timeSlot: 'Today · 15:30',
            cadence: 'Weekdays',
            category: 'Routine',
          },
        };
  }

  const isGriefOrBoundary =
    lower.includes('grief') ||
    lower.includes('sad') ||
    lower.includes('lonely') ||
    lower.includes('boundary') ||
    lower.includes('سوگ') ||
    lower.includes('غم') ||
    lower.includes('تنها') ||
    lower.includes('مرز') ||
    lower.includes('فقدان');

  if (isGriefOrBoundary) {
    return isFa
      ? {
          sender: 'companion',
          text: 'کاملاً طبیعی است که الان دلتان سنگین و حساس باشد. حق دارید آهسته حرکت کنید و بدون نیاز به توضیح اضافی برای دیگران، از فضای عاطفی خود مراقبت کنید.',
          suggestedSchedule: {
            title: 'چک‌این ملایم عصرگاهی',
            timeSlot: 'فردا · ۱۹:۰۰',
            cadence: 'هفتگی',
            category: 'Check-In',
          },
        }
      : {
          sender: 'companion',
          text: 'It makes complete sense that this feels tender. You are allowed to move slowly and protect your emotional bandwidth without over-explaining yourself to everyone around you.',
          suggestedSchedule: {
            title: 'Gentle Evening Reflection Check-In',
            timeSlot: 'Tomorrow · 19:00',
            cadence: 'Weekly',
            category: 'Check-In',
          },
        };
  }

  const contextPathway =
    activePathway ?? CLINICAL_PATHWAYS.find((p) => p.id === moodPreset.recommendedPathwayId);

  if (isFa) {
    const moodFa = MOOD_FA[moodId]?.label ?? moodPreset.label;
    const pathwayFaTitle = contextPathway
      ? PATHWAY_FA[contextPathway.id]?.title ?? contextPathway.title
      : '';
    return {
      sender: 'companion',
      text: `صدایتان را می‌شنوم. چک کردن حال خودتان در وضعیت «${moodFa}» نشانه‌ی صداقتی آرام با خود است. ${
        pathwayFaTitle
          ? `اگر مایل باشید می‌توانیم با تکیه بر مسیر «${pathwayFaTitle}» یک قدم سبک و بی‌فشار برای امروز برداریم.`
          : 'دوست دارید موضوعی که در ذهنتان است را به یک قدم کوچک و آرام تقسیم کنیم؟'
      }`,
      suggestedSchedule: {
        title: 'مکث آگاهانه نیمروز',
        timeSlot: 'فردا · ۱۲:۳۰',
        cadence: 'سه روز در هفته',
        category: 'Check-In',
      },
    };
  }

  return {
    sender: 'companion',
    text: `I hear you. Checking in while feeling ${moodPreset.label.toLowerCase()} takes quiet honesty. ${
      contextPathway
        ? `If it feels supportive, we can draw from "${contextPathway.title}" and take one gentle, low-pressure step today.`
        : 'Would you like to break what is on your mind into one small next step or add a calm reminder to your day?'
    }`,
    suggestedSchedule: {
      title: 'Mindful Midday Pause & Check-In',
      timeSlot: 'Tomorrow · 12:30',
      cadence: 'Mon / Wed / Fri',
      category: 'Check-In',
    },
  };
}

export type ScheduleMutation =
  | { type: 'accept'; id: string }
  | { type: 'snooze'; id: string }
  | { type: 'complete'; id: string }
  | { type: 'reschedule'; id: string; nextTimeSlot: string }
  | { type: 'remove'; id: string }
  | {
      type: 'add';
      title: string;
      timeSlot: string;
      cadence: string;
      category: ScheduleItem['category'];
      source: ScheduleItem['source'];
      status?: ScheduleItem['status'];
    };

export function snoozeTimeSlot(timeSlot: string): string {
  const match = timeSlot.match(/(\d{1,2}):(\d{2})/);
  if (!match) return `${timeSlot} (+1h)`;
  const hour = Number(match[1]);
  const minute = match[2];
  const nextHour = (hour + 1) % 24;
  const formattedHour =
    timeSlot.includes('PM') || timeSlot.includes('AM')
      ? String(nextHour === 0 ? 12 : nextHour > 12 ? nextHour - 12 : nextHour)
      : String(nextHour).padStart(2, '0');
  return timeSlot.replace(match[0], `${formattedHour}:${minute}`);
}

export function applyScheduleAction(
  items: ScheduleItem[],
  mutation: ScheduleMutation,
): ScheduleItem[] {
  switch (mutation.type) {
    case 'accept':
      return items.map((item) =>
        item.id === mutation.id ? { ...item, status: 'accepted' } : item,
      );
    case 'snooze':
      return items.map((item) =>
        item.id === mutation.id
          ? { ...item, timeSlot: snoozeTimeSlot(item.timeSlot), status: 'proposed' }
          : item,
      );
    case 'complete':
      return items.map((item) =>
        item.id === mutation.id
          ? { ...item, status: item.status === 'completed' ? 'accepted' : 'completed' }
          : item,
      );
    case 'reschedule':
      if (!mutation.nextTimeSlot.trim()) return items;
      return items.map((item) =>
        item.id === mutation.id
          ? { ...item, timeSlot: mutation.nextTimeSlot.trim(), status: 'accepted' }
          : item,
      );
    case 'remove':
      return items.filter((item) => item.id !== mutation.id);
    case 'add': {
      const title = mutation.title.trim();
      const timeSlot = mutation.timeSlot.trim();
      if (!title || !timeSlot) return items;
      const newItem: ScheduleItem = {
        id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        timeSlot,
        cadence: mutation.cadence.trim() || 'Once',
        category: mutation.category,
        status: mutation.status ?? 'accepted',
        source: mutation.source,
      };
      return [newItem, ...items];
    }
  }
}

export function addGratitudeNote(
  posts: GratitudePost[],
  rawMessage: string,
  theme: GratitudePost['theme'],
  region = 'Global Circle',
  lang: LocaleCode = 'en',
): { posts: GratitudePost[]; error?: string } {
  const message = rawMessage.trim();
  if (message.length < 6) {
    return {
      posts,
      error: UI_STRINGS[lang].social.errors.shortGratitude,
    };
  }

  const newPost: GratitudePost = {
    id: `grat-${Date.now()}`,
    message,
    theme,
    region: region.trim() || (lang === 'fa' ? UI_STRINGS.fa.social.globalCircle : 'Global Circle'),
    createdAt: lang === 'fa' ? UI_STRINGS.fa.social.justNow : 'Just now',
    hearts: 1,
    heartedByMe: true,
  };

  return {
    posts: [newPost, ...posts],
  };
}

export interface BreathingState {
  phaseKey: 'Inhale' | 'Hold' | 'Exhale';
  phase: string;
  secondsRemaining: number;
  progressPct: number;
  guidance: string;
}

export function getBreathingPhase(
  elapsedSeconds: number,
  lang: LocaleCode = 'en',
): BreathingState {
  // 12-second soothing 4-2-6 cycle (4s inhale, 2s gentle hold, 6s longer exhale)
  const cycleSec = ((Math.floor(elapsedSeconds) % 12) + 12) % 12;
  const isFa = lang === 'fa';
  if (cycleSec < 4) {
    const remaining = 4 - cycleSec;
    return {
      phaseKey: 'Inhale',
      phase: isFa ? 'دم' : 'Inhale',
      secondsRemaining: remaining,
      progressPct: Math.round(((cycleSec + 1) / 4) * 100),
      guidance: isFa
        ? 'به آرامی از بینی نفس بکشید'
        : 'Breathe in slowly through your nose',
    };
  }
  if (cycleSec < 6) {
    const remaining = 6 - cycleSec;
    return {
      phaseKey: 'Hold',
      phase: isFa ? 'نگهدار' : 'Hold',
      secondsRemaining: remaining,
      progressPct: Math.round(((cycleSec - 3) / 2) * 100),
      guidance: isFa
        ? 'بدون فشار چند لحظه نگه دارید'
        : 'Rest softly without tension',
    };
  }
  const remaining = 12 - cycleSec;
  return {
    phaseKey: 'Exhale',
    phase: isFa ? 'بازدم' : 'Exhale',
    secondsRemaining: remaining,
    progressPct: Math.round(((cycleSec - 5) / 6) * 100),
    guidance: isFa
      ? 'شانه‌ها را با یک بازدم طولانی رها کنید'
      : 'Let your shoulders drop on a long exhale',
  };
}

export function filterGratitudePosts(
  posts: GratitudePost[],
  themeFilter: 'All' | GratitudePost['theme'],
): GratitudePost[] {
  if (themeFilter === 'All') return posts;
  return posts.filter((post) => post.theme === themeFilter);
}

export function filterSocialPosts(
  posts: SocialPost[],
  category: 'All' | SocialPostCategory,
): SocialPost[] {
  if (category === 'All') return posts;
  return posts.filter((post) => post.category === category);
}

export function createSocialPost(
  posts: SocialPost[],
  rawContent: string,
  category: SocialPostCategory,
  role: PeerRole = 'Peer',
  lang: LocaleCode = 'en',
): { posts: SocialPost[]; error?: string } {
  const content = rawContent.trim();
  if (content.length < 4) {
    return {
      posts,
      error: UI_STRINGS[lang].social.errors.shortPost,
    };
  }
  const newPost: SocialPost = {
    id: `post-${Date.now()}`,
    author: lang === 'fa' ? UI_STRINGS.fa.social.youAuthor : 'You',
    role,
    city: lang === 'fa' ? UI_STRINGS.fa.social.globalCircle : 'Global Circle',
    category,
    content,
    createdAt: lang === 'fa' ? UI_STRINGS.fa.social.justNow : 'Just now',
    likes: 1,
    likedByMe: true,
    hugs: 0,
    comments: [],
  };
  return { posts: [newPost, ...posts] };
}

export function addSocialComment(
  posts: SocialPost[],
  postId: string,
  rawText: string,
  lang: LocaleCode = 'en',
): SocialPost[] {
  const text = rawText.trim();
  if (!text) return posts;
  return posts.map((post) => {
    if (post.id !== postId) return post;
    return {
      ...post,
      comments: [
        ...post.comments,
        {
          id: `comment-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          author: lang === 'fa' ? UI_STRINGS.fa.social.youAuthor : 'You',
          role: 'Peer',
          text,
          createdAt: lang === 'fa' ? UI_STRINGS.fa.social.justNow : 'Just now',
        },
      ],
    };
  });
}

export function nextFriendStatus(current: FriendStatus): FriendStatus {
  if (current === 'none') return 'pending';
  if (current === 'pending') return 'connected';
  return 'none';
}

/**
 * Explicit friend-request state machine. Actions that do not apply to the
 * current state leave it unchanged, so a stray click can never disconnect anyone.
 */
export function applyFriendAction(current: FriendStatus, action: FriendAction): FriendStatus {
  switch (action) {
    case 'send':
      return current === 'none' ? 'pending' : current;
    case 'cancel':
      return current === 'pending' ? 'none' : current;
    case 'accept':
      return current === 'incoming' ? 'connected' : current;
    case 'decline':
      return current === 'incoming' ? 'none' : current;
    case 'remove':
      return current === 'connected' ? 'none' : current;
  }
}

export function createAudioRoom(
  rooms: AudioRoom[],
  rawTitle: string,
  rawTopic: string,
  category: AudioRoom['category'],
  lang: LocaleCode = 'en',
): { rooms: AudioRoom[]; error?: string } {
  const title = rawTitle.trim();
  const topic = rawTopic.trim();
  if (title.length < 3 || topic.length < 3) {
    return {
      rooms,
      error: UI_STRINGS[lang].social.errors.shortRoom,
    };
  }
  const room: AudioRoom = {
    id: `room-${Date.now()}`,
    title,
    topic,
    category,
    host: lang === 'fa' ? UI_STRINGS.fa.social.youFacilitator : 'You (Facilitator)',
    region: lang === 'fa' ? 'جهانی' : 'Global',
    listeners: 1,
    scheduleLabel: lang === 'fa' ? 'زنده' : 'Live Now',
    isLive: true,
  };
  return { rooms: [room, ...rooms] };
}
