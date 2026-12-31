import {
  AudioRoom,
  ClinicalPathway,
  FriendStatus,
  GratitudePost,
  LocaleCode,
  MoodId,
  PathwayCategoryGroup,
  PeerRole,
  ScheduleItem,
  SocialPost,
  SocialPostCategory,
  SoundscapeId,
  SpatialDirection,
  StoryboardStep,
  SupportPeer,
} from '../types/mindsync';

import { EXTRA_STRINGS } from './extra';

export interface UiDictionary {
  brandName: string;
  nav: {
    calmHub: string;
    pathways: string;
    social: string;
    storyboard: string;
    journeyMobile: string;
    languageButtonLabel: string;
    languageShort: string;
  };
  footer: {
    tagline: string;
    openStoryboard: string;
  };
  calmHub: {
    companionHeading: string;
    arrivingLabel: string;
    you: string;
    companion: string;
    listeningGently: string;
    confirmReset: string;
    inputPlaceholder: string;
    inputLabel: string;
    send: string;
    schedulerHeading: string;
    checkInsCount: (count: number) => string;
    addReminder: string;
    reminderTitlePlaceholder: string;
    reminderTitleLabel: string;
    reminderTimeLabel: string;
    defaultCustomTime: string;
    save: string;
    emptySchedule: string;
    aiProposed: string;
    confirm: string;
    check: string;
    done: string;
    reschedule: string;
    plusOneHour: string;
    removePrefix: string;
    soundscapeHeading: string;
    orbit360: string;
    playAudio: string;
    pauseAudio: string;
    masterVolumeLabel: string;
    breatheIdleTitle: string;
    tapOrbPrompt: string;
    startOrbAria: string;
    pauseOrbAria: string;
    secondsSuffix: string;
    quickFeels: {
      id: string;
      label: string;
      promptEn: string;
      promptFa: string;
    }[];
    quickSchedules: {
      id: string;
      titleEn: string;
      titleFa: string;
      timeSlotEn: string;
      timeSlotFa: string;
      category: ScheduleItem['category'];
    }[];
    rescheduleSlots: { en: string; fa: string }[];
  };
  pathways: {
    eyebrow: string;
    heading: string;
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    noMatch: string;
    showAllTiles: string;
    quickReliefLabel: string;
    quickReliefBtn: string;
    guidedPathBtn: string;
    hideStepsBtn: string;
    aiCompanionBtn: string;
    bookReminderBtn: string;
    scheduledBtn: string;
    groups: Record<PathwayCategoryGroup, string>;
  };
  social: {
    eyebrow: string;
    heading: string;
    inRoomPrefix: string;
    leave: string;
    tabs: {
      feed: string;
      rooms: string;
      podcasts: string;
      gratitude: string;
    };
    feedHeading: string;
    rolesSubtitle: string;
    postPlaceholder: string;
    postInputLabel: string;
    postCategoryLabel: string;
    postRoleLabel: string;
    sharePost: string;
    supportBtn: string;
    warmHugBtn: string;
    repliesBtn: string;
    replyPlaceholder: string;
    replyBtn: string;
    peersHeading: string;
    peersSummary: (connected: number, pending: number) => string;
    voiceClubsBtn: string;
    filterAll: string;
    filterConnected: string;
    filterPending: string;
    friendAdd: string;
    friendPending: string;
    friendConnected: string;
    roomsHeading: string;
    roomsSubheading: string;
    createRoomBtn: string;
    roomTitlePlaceholder: string;
    roomTopicPlaceholder: string;
    roomTitleLabel: string;
    roomTopicLabel: string;
    roomCategoryLabel: string;
    roomHint: string;
    openRoomBtn: string;
    listeningCount: (count: number) => string;
    leaveRoom: string;
    joinAudio: string;
    notifyMe: string;
    podcastsHeading: string;
    podcastsSubheading: string;
    allTopics: string;
    resetBtn: string;
    listenBtn: string;
    pauseBtn: string;
    gratitudeHeading: string;
    gratitudeSubheading: string;
    gratitudePlaceholder: string;
    gratitudeThemeLabel: string;
    postAnonymously: string;
    globalCircle: string;
    justNow: string;
    youAuthor: string;
    youFacilitator: string;
    errors: {
      shortPost: string;
      shortRoom: string;
      shortGratitude: string;
    };
  };
  storyboard: {
    title: string;
    subtitle: string;
    close: string;
    jump: string;
  };
  directions: Record<SpatialDirection, string>;
  postCategories: Record<'All' | SocialPostCategory, string>;
  roles: Record<PeerRole, string>;
  roomCategories: Record<'All' | AudioRoom['category'], string>;
  gratitudeThemes: Record<'All' | GratitudePost['theme'], string>;
  scheduleCategories: Record<ScheduleItem['category'], string>;
}

export const UI_STRINGS: Record<LocaleCode, UiDictionary> = {
  en: {
    brandName: 'RavanPlus',
    nav: {
      calmHub: 'Calm Hub',
      pathways: 'Pathways',
      social: 'Social',
      storyboard: 'Storyboard',
      journeyMobile: 'Journey',
      languageButtonLabel: 'Switch language to Persian',
      languageShort: 'فارسی',
    },
    footer: {
      tagline: 'RavanPlus · Persian-first calm care & a path to real psychologists',
      openStoryboard: 'Open Storyboard',
    },
    calmHub: {
      companionHeading: 'Empathetic AI Companion',
      arrivingLabel: 'Arriving',
      you: 'You',
      companion: 'Companion',
      listeningGently: 'Listening gently...',
      confirmReset: 'Confirm Reset',
      inputPlaceholder: 'Share a thought or tap a feeling above...',
      inputLabel: 'Write to AI Companion',
      send: 'Send',
      schedulerHeading: 'Smart AI Schedule',
      checkInsCount: (c) => `${c} check-ins & reminders`,
      addReminder: 'Add Reminder',
      reminderTitlePlaceholder: 'e.g., Afternoon Breath Pause',
      reminderTitleLabel: 'Reminder title',
      reminderTimeLabel: 'Reminder time',
      defaultCustomTime: 'Tomorrow · 11:00 AM',
      save: 'Save',
      emptySchedule: 'No active check-ins. Tap a 1-tap preset below to add one.',
      aiProposed: 'AI Proposed',
      confirm: 'Confirm',
      check: 'Check',
      done: 'Done',
      reschedule: 'Reschedule',
      plusOneHour: '+1 Hour',
      removePrefix: 'Remove',
      soundscapeHeading: '3D Spatial Soundscape',
      orbit360: '360° Orbit',
      playAudio: 'Play Audio',
      pauseAudio: 'Pause',
      masterVolumeLabel: 'Master audio volume',
      breatheIdleTitle: 'Breathe',
      tapOrbPrompt: 'Tap orb for 4-2-6 calm rhythm',
      startOrbAria: 'Start 4-2-6 breathing orb',
      pauseOrbAria: 'Pause breathing orb',
      secondsSuffix: 's',
      quickFeels: [
        {
          id: 'slow-breath',
          label: 'Slow Breath',
          promptEn: 'My chest feels tight and I need help slowing my breath right now.',
          promptFa: 'قفسه سینه‌ام گرفته و الان کمک می‌خواهم نفسم را آرام کنم.',
        },
        {
          id: 'racing-thoughts',
          label: 'Racing Thoughts',
          promptEn: 'My thoughts are racing and I feel anxious.',
          promptFa: 'افکارم خیلی تند می‌چرخند و احساس اضطراب دارم.',
        },
        {
          id: 'help-sleep',
          label: 'Help Me Sleep',
          promptEn: 'I cannot sleep tonight and my mind stays alert.',
          promptFa: 'امشب خوابم نمی‌برد و ذهنم مدام هوشیار مانده است.',
        },
        {
          id: 'ease-overwhelm',
          label: 'Ease Overwhelm',
          promptEn: 'I feel overwhelmed and burned out from everything.',
          promptFa: 'احساس فشار زیاد و فرسودگی از همه‌چیز دارم.',
        },
      ],
      quickSchedules: [
        {
          id: 'qs-breath',
          titleEn: 'Breathing Reminder',
          titleFa: 'یادآور تنفس آرام',
          timeSlotEn: 'Today · 3:00 PM',
          timeSlotFa: 'امروز · ۱۵:۰۰',
          category: 'Breathing',
        },
        {
          id: 'qs-evening',
          titleEn: 'Evening Check-In',
          titleFa: 'چک‌این شبانه',
          timeSlotEn: 'Tonight · 9:30 PM',
          timeSlotFa: 'امشب · ۲۱:۳۰',
          category: 'Check-In',
        },
        {
          id: 'qs-morning',
          titleEn: 'Morning Light',
          titleFa: 'شروع آرام صبح',
          timeSlotEn: 'Tomorrow · 8:30 AM',
          timeSlotFa: 'فردا · ۰۸:۳۰',
          category: 'Routine',
        },
      ],
      rescheduleSlots: [
        { en: 'Today · 5:30 PM', fa: 'امروز · ۱۷:۳۰' },
        { en: 'Tonight · 10:00 PM', fa: 'امشب · ۲۲:۰۰' },
        { en: 'Tomorrow · 9:00 AM', fa: 'فردا · ۰۹:۰۰' },
      ],
    },
    pathways: {
      eyebrow: 'Clinical & Psychiatry Care · 1–2 Tap Action Cards',
      heading: 'Choose what feels closest right now',
      searchPlaceholder: 'Optional search (ADHD, panic, sleep...)',
      searchLabel: 'Search care pathways',
      clearSearch: 'Clear search',
      noMatch: 'No matching care tile',
      showAllTiles: 'Show All Tiles',
      quickReliefLabel: 'Quick Relief',
      quickReliefBtn: 'Quick Relief',
      guidedPathBtn: 'Guided Path',
      hideStepsBtn: 'Hide Steps',
      aiCompanionBtn: 'AI Companion',
      bookReminderBtn: 'Book Reminder',
      scheduledBtn: 'Scheduled',
      groups: {
        all: 'All (11)',
        emotional: 'Mood',
        'nervous-system': 'Nervous System',
        'cognitive-sleep': 'Cognitive & Sleep',
        'connection-identity': 'Relationships',
      },
    },
    social: {
      eyebrow: 'Social & Warmth Space · Peers · Facilitators · Advocates',
      heading: 'Gentle mental health community, zero pressure',
      inRoomPrefix: 'In room:',
      leave: 'Leave',
      tabs: {
        feed: 'Feed & Peers',
        rooms: 'Clubs & Voice Rooms',
        podcasts: 'Shared Podcasts',
        gratitude: 'Gratitude Wall',
      },
      feedHeading: 'Community Check-In & Stories',
      rolesSubtitle: 'Peers · Facilitators · Storytellers',
      postPlaceholder: 'Optional: share a gentle check-in, win, or advocacy note...',
      postInputLabel: 'Share a check-in, milestone, or reflection',
      postCategoryLabel: 'Post category',
      postRoleLabel: 'Post as role',
      sharePost: 'Share Post',
      supportBtn: 'Support',
      warmHugBtn: 'Warm Hug',
      repliesBtn: 'Replies',
      replyPlaceholder: 'Write a kind encouragement...',
      replyBtn: 'Reply',
      peersHeading: 'People & Support Peers',
      peersSummary: (c, p) => `${c} connected · ${p} pending`,
      voiceClubsBtn: 'Voice Clubs',
      filterAll: 'All',
      filterConnected: 'Connected',
      filterPending: 'Pending',
      friendAdd: 'Add Friend',
      friendPending: 'Pending',
      friendConnected: 'Connected',
      roomsHeading: 'Clubs & Voice Support Rooms',
      roomsSubheading: 'Camera-free audio circles led by facilitators and community peers',
      createRoomBtn: 'Create Club / Room',
      roomTitlePlaceholder: 'Room name (e.g., Quiet Midnight Tea)',
      roomTopicPlaceholder: 'Short topic (e.g., Silent reading & breath)',
      roomTitleLabel: 'Room title',
      roomTopicLabel: 'Room topic',
      roomCategoryLabel: 'Room category',
      roomHint: 'Opens immediately as live audio circle',
      openRoomBtn: 'Open Room',
      listeningCount: (c) => `${c} listening`,
      leaveRoom: 'Leave Room',
      joinAudio: 'Join Audio',
      notifyMe: 'Notify Me',
      podcastsHeading: 'Shared Audio Podcasts',
      podcastsSubheading: 'Clinician & peer audio reflections you can play anytime',
      allTopics: 'All Topics',
      resetBtn: 'Reset',
      listenBtn: 'Listen',
      pauseBtn: 'Pause',
      gratitudeHeading: 'Anonymous Gratitude & Kindness Wall',
      gratitudeSubheading: '1-tap kindness drop or optional anonymous note shared globally',
      gratitudePlaceholder: 'Optional: write a short anonymous note...',
      gratitudeThemeLabel: 'Note theme',
      postAnonymously: 'Post Anonymously',
      globalCircle: 'Global Circle',
      justNow: 'Just now',
      youAuthor: 'You',
      youFacilitator: 'You (Facilitator)',
      errors: {
        shortPost: 'Add a few words or pick a quick check-in template.',
        shortRoom: 'Enter a room title and short topic (at least 3 characters).',
        shortGratitude: 'Please share at least a few words (minimum 6 characters) before posting.',
      },
    },
    storyboard: {
      title: 'User Journey Storyboard',
      subtitle: 'Jump straight to any live interactive view',
      close: 'Close',
      jump: 'Jump',
    },
    directions: {
      front: 'Front',
      right: 'Right',
      back: 'Back',
      left: 'Left',
      above: 'Above',
      below: 'Below',
    },
    postCategories: {
      All: 'All',
      'Check-In': 'Check-In',
      Milestone: 'Milestone',
      Story: 'Story',
      Advocacy: 'Advocacy',
    },
    roles: {
      Peer: 'Peer',
      'Support Seeker': 'Support Seeker',
      Facilitator: 'Facilitator',
      Storyteller: 'Storyteller',
      Advocate: 'Advocate',
    },
    roomCategories: {
      All: 'All',
      'Calm & Breath': 'Calm & Breath',
      'Focus & ADHD': 'Focus & ADHD',
      Sleep: 'Sleep',
      Caregivers: 'Caregivers',
    },
    gratitudeThemes: {
      All: 'All',
      Gratitude: 'Gratitude',
      Encouragement: 'Encouragement',
      'Quiet Win': 'Quiet Win',
    },
    scheduleCategories: {
      Breathing: 'Breathing',
      Reflection: 'Reflection',
      'Check-In': 'Check-In',
      Routine: 'Routine',
    },
  },
  fa: {
    brandName: 'روان‌پلاس',
    nav: {
      calmHub: 'مرکز آرامش',
      pathways: 'مسیرهای درمانی',
      social: 'شبکه همدلی',
      storyboard: 'سفر کاربر',
      journeyMobile: 'سفر کاربر',
      languageButtonLabel: 'تغییر زبان به انگلیسی',
      languageShort: 'EN',
    },
    footer: {
      tagline: 'روان‌پلاس · مراقبت آرام فارسی و مسیر روشن به روان‌شناسان واقعی',
      openStoryboard: 'نمایش سفر کاربر',
    },
    calmHub: {
      companionHeading: 'همراه هوشمند همدل',
      arrivingLabel: 'وضعیت فعلی',
      you: 'شما',
      companion: 'همراه',
      listeningGently: 'در حال گوش دادن با آرامش...',
      confirmReset: 'تایید زمان‌بندی',
      inputPlaceholder: 'احساستان را بنویسید یا یکی از گزینه‌های بالا را لمس کنید...',
      inputLabel: 'نوشتن برای همراه هوش مصنوعی',
      send: 'ارسال',
      schedulerHeading: 'برنامه‌ریز هوشمند',
      checkInsCount: (c) => `${c} یادآور و چک‌این`,
      addReminder: 'افزودن یادآور',
      reminderTitlePlaceholder: 'مثلاً: مکث تنفس عصرگاهی',
      reminderTitleLabel: 'عنوان یادآور',
      reminderTimeLabel: 'زمان یادآور',
      defaultCustomTime: 'فردا · ۱۱:۰۰ صبح',
      save: 'ذخیره',
      emptySchedule: 'برنامه فعالی ندارید. با یک لمس از پایین اضافه کنید.',
      aiProposed: 'پیشنهاد هوش مصنوعی',
      confirm: 'تایید',
      check: 'انجام',
      done: 'تکمیل شد',
      reschedule: 'تغییر زمان',
      plusOneHour: '+۱ ساعت بعد',
      removePrefix: 'حذف',
      soundscapeHeading: 'چشم‌انداز صوتی سه‌بعدی',
      orbit360: 'چرخش ۳۶۰ درجه',
      playAudio: 'پخش صدا',
      pauseAudio: 'توقف',
      masterVolumeLabel: 'صدای اصلی',
      breatheIdleTitle: 'تنفس',
      tapOrbPrompt: 'برای ریتم آرامش ۴-۲-۶ گوی را لمس کنید',
      startOrbAria: 'شروع گوی تنفس ۴-۲-۶',
      pauseOrbAria: 'توقف گوی تنفس',
      secondsSuffix: ' ثانیه',
      quickFeels: [
        {
          id: 'slow-breath',
          label: 'آرام‌سازی نفس',
          promptEn: 'My chest feels tight and I need help slowing my breath right now.',
          promptFa: 'قفسه سینه‌ام گرفته و الان کمک می‌خواهم نفسم را آرام کنم.',
        },
        {
          id: 'racing-thoughts',
          label: 'افکار شلوغ',
          promptEn: 'My thoughts are racing and I feel anxious.',
          promptFa: 'افکارم خیلی تند می‌چرخند و احساس اضطراب دارم.',
        },
        {
          id: 'help-sleep',
          label: 'کمک به خواب',
          promptEn: 'I cannot sleep tonight and my mind stays alert.',
          promptFa: 'امشب خوابم نمی‌برد و ذهنم مدام هوشیار مانده است.',
        },
        {
          id: 'ease-overwhelm',
          label: 'کاهش فشار',
          promptEn: 'I feel overwhelmed and burned out from everything.',
          promptFa: 'احساس فشار زیاد و فرسودگی از همه‌چیز دارم.',
        },
      ],
      quickSchedules: [
        {
          id: 'qs-breath',
          titleEn: 'Breathing Reminder',
          titleFa: 'یادآور تنفس آرام',
          timeSlotEn: 'Today · 3:00 PM',
          timeSlotFa: 'امروز · ۱۵:۰۰',
          category: 'Breathing',
        },
        {
          id: 'qs-evening',
          titleEn: 'Evening Check-In',
          titleFa: 'چک‌این شبانه',
          timeSlotEn: 'Tonight · 9:30 PM',
          timeSlotFa: 'امشب · ۲۱:۳۰',
          category: 'Check-In',
        },
        {
          id: 'qs-morning',
          titleEn: 'Morning Light',
          titleFa: 'شروع آرام صبح',
          timeSlotEn: 'Tomorrow · 8:30 AM',
          timeSlotFa: 'فردا · ۰۸:۳۰',
          category: 'Routine',
        },
      ],
      rescheduleSlots: [
        { en: 'Today · 5:30 PM', fa: 'امروز · ۱۷:۳۰' },
        { en: 'Tonight · 10:00 PM', fa: 'امشب · ۲۲:۰۰' },
        { en: 'Tomorrow · 9:00 AM', fa: 'فردا · ۰۹:۰۰' },
      ],
    },
    pathways: {
      eyebrow: 'مراقبت روان‌شناختی و روان‌پزشکی · انتخاب سریع با ۱ تا ۲ لمس',
      heading: 'موضوعی که الان به حالتان نزدیک‌تر است را انتخاب کنید',
      searchPlaceholder: 'جستجوی سریع (اضطراب، خواب، بیش‌فعالی، ADHD...)',
      searchLabel: 'جستجو در مسیرهای درمانی',
      clearSearch: 'پاک کردن جستجو',
      noMatch: 'موردی با این جستجو پیدا نشد',
      showAllTiles: 'نمایش همه مسیرها',
      quickReliefLabel: 'آرام‌سازی فوری',
      quickReliefBtn: 'آرام‌سازی فوری',
      guidedPathBtn: 'گام‌های راهنما',
      hideStepsBtn: 'پنهان کردن گام‌ها',
      aiCompanionBtn: 'گفتگو با همراه',
      bookReminderBtn: 'ثبت یادآور تمرین',
      scheduledBtn: 'زمان‌بندی شد',
      groups: {
        all: 'همه (۱۱)',
        emotional: 'خلق و احساس',
        'nervous-system': 'سیستم عصبی',
        'cognitive-sleep': 'شناخت و خواب',
        'connection-identity': 'روابط و هویت',
      },
    },
    social: {
      eyebrow: 'فضای اجتماعی و همدلی · هم‌مسیرها · تسهیل‌گران · حامیان',
      heading: 'شبکه اجتماعی سلامت روان، آرام و بدون قضاوت',
      inRoomPrefix: 'در اتاق:',
      leave: 'خروج',
      tabs: {
        feed: 'فید و هم‌مسیرها',
        rooms: 'کلاب‌ها و اتاق‌های صوتی',
        podcasts: 'پادکست‌های صوتی',
        gratitude: 'دیوار قدردانی',
      },
      feedHeading: 'چک‌این و داستان‌های جامعه',
      rolesSubtitle: 'هم‌مسیرها · تسهیل‌گران · راویان',
      postPlaceholder: 'اختیاری: حال‌وهوای امروز، دستاورد کوچک یا تجربه خود را بنویسید...',
      postInputLabel: 'اشتراک‌گذاری چک‌این یا تجربه',
      postCategoryLabel: 'دسته‌بندی پست',
      postRoleLabel: 'نقش شما',
      sharePost: 'انتشار پست',
      supportBtn: 'حمایت',
      warmHugBtn: 'آغوش گرم',
      repliesBtn: 'پاسخ‌ها',
      replyPlaceholder: 'یک جمله دلگرم‌کننده بنویسید...',
      replyBtn: 'ارسال پاسخ',
      peersHeading: 'افراد و هم‌مسیرهای حمایتی',
      peersSummary: (c, p) => `${c} دوست متصل · ${p} در انتظار`,
      voiceClubsBtn: 'اتاق‌های صوتی',
      filterAll: 'همه',
      filterConnected: 'متصل',
      filterPending: 'در انتظار',
      friendAdd: 'افزودن دوست',
      friendPending: 'در انتظار تایید',
      friendConnected: 'متصل',
      roomsHeading: 'کلاب‌ها و اتاق‌های گفتگوی صوتی',
      roomsSubheading: 'دایره‌های صوتی بدون دوربین با همراهی تسهیل‌گران و هم‌مسیرها',
      createRoomBtn: 'ایجاد کلاب / اتاق',
      roomTitlePlaceholder: 'نام اتاق (مثلاً: چای آرامش نیمه‌شب)',
      roomTopicPlaceholder: 'موضوع کوتاه (مثلاً: تنفس آرام و سکوت مشترک)',
      roomTitleLabel: 'عنوان اتاق',
      roomTopicLabel: 'موضوع اتاق',
      roomCategoryLabel: 'دسته‌بندی اتاق',
      roomHint: 'بلافاصله به‌صورت اتاق صوتی زنده باز می‌شود',
      openRoomBtn: 'باز کردن اتاق',
      listeningCount: (c) => `${c} شنونده`,
      leaveRoom: 'خروج از اتاق',
      joinAudio: 'ورود به صدا',
      notifyMe: 'خبرم کن',
      podcastsHeading: 'پادکست‌های صوتی مشترک',
      podcastsSubheading: 'گفتارهای کوتاه تخصصی و تجربی برای هر زمان از روز',
      allTopics: 'همه موضوعات',
      resetBtn: 'از ابتدا',
      listenBtn: 'گوش دادن',
      pauseBtn: 'توقف',
      gratitudeHeading: 'دیوار قدردانی و مهربانی ناشناس',
      gratitudeSubheading: 'ارسال حس خوب با یک لمس یا نوشتن یادداشت ناشناس برای دیگران',
      gratitudePlaceholder: 'اختیاری: یک یادداشت کوتاه و ناشناس بنویسید...',
      gratitudeThemeLabel: 'موضوع یادداشت',
      postAnonymously: 'ارسال ناشناس',
      globalCircle: 'دایره جهانی',
      justNow: 'هم‌اکنون',
      youAuthor: 'شما',
      youFacilitator: 'شما (تسهیل‌گر)',
      errors: {
        shortPost: 'لطفاً چند کلمه بنویسید یا یکی از الگوهای آماده بالا را انتخاب کنید.',
        shortRoom: 'عنوان و موضوع کوتاه اتاق (حداقل ۳ کاراکتر) را وارد کنید.',
        shortGratitude: 'لطفاً قبل از ارسال حداقل ۶ کاراکتر بنویسید.',
      },
    },
    storyboard: {
      title: 'استوری‌بورد سفر کاربر',
      subtitle: 'پرش مستقیم به هر مرحله تعاملی پلتفرم',
      close: 'بستن',
      jump: 'مشاهده',
    },
    directions: {
      front: 'جلو',
      right: 'راست',
      back: 'عقب',
      left: 'چپ',
      above: 'بالا',
      below: 'پایین',
    },
    postCategories: {
      All: 'همه',
      'Check-In': 'چک‌این',
      Milestone: 'دستاورد',
      Story: 'تجربه',
      Advocacy: 'آگاهی‌بخشی',
    },
    roles: {
      Peer: 'هم‌مسیر',
      'Support Seeker': 'جویای حمایت',
      Facilitator: 'تسهیل‌گر',
      Storyteller: 'راوی',
      Advocate: 'حامی سلامت روان',
    },
    roomCategories: {
      All: 'همه',
      'Calm & Breath': 'آرامش و تنفس',
      'Focus & ADHD': 'تمرکز و ADHD',
      Sleep: 'خواب',
      Caregivers: 'مراقبان',
    },
    gratitudeThemes: {
      All: 'همه',
      Gratitude: 'قدردانی',
      Encouragement: 'دلگرمی',
      'Quiet Win': 'پیروزی کوچک',
    },
    scheduleCategories: {
      Breathing: 'تنفس',
      Reflection: 'بازنگری',
      'Check-In': 'چک‌این',
      Routine: 'روتین',
    },
  },
};

export const MOOD_FA: Record<
  MoodId,
  {
    label: string;
    cue: string;
    reflectionTitle: string;
    reflectionNote: string;
    groundingAction: string;
  }
> = {
  radiant: {
    label: 'پرانرژی',
    cue: 'انرژی متعادل · تمرکز باز',
    reflectionTitle: 'ثبت آنچه امروز خوب پیش می‌رود',
    reflectionNote: 'وقتی ذهن شفاف است، ۹۰ ثانیه وقت بگذارید و عادت یا مرزی که این آرامش را ساخت یادداشت کنید.',
    groundingAction: 'یک یادداشت دلگرمی روی دیوار قدردانی بگذارید یا ریتم فعلی را ذخیره کنید.',
  },
  calm: {
    label: 'آرام',
    cue: 'تنفس پیوسته · تنش کم',
    reflectionTitle: 'محافظت از تعادل آرام خود',
    reflectionNote: 'آرامش نیازی به عجله ندارد. شانه‌ها را رها کنید و قبل از پذیرفتن کار جدید، فضای خالی تقویم را حفظ کنید.',
    groundingAction: '۵ دقیقه به صدای باران جنگل گوش دهید یا یک یادآور عصرگاهی ثبت کنید.',
  },
  anxious: {
    label: 'مضطرب',
    cue: 'سیستم عصبی هوشیار · افکار تند',
    reflectionTitle: 'بازگرداندن توجه به حس‌های فیزیکی',
    reflectionNote: 'اضطراب توجه را به آینده‌های نساخته می‌کشد. بازدم را کمی طولانی‌تر از دم کنید تا پیام ایمنی به عصب واگ برسد.',
    groundingAction: 'صدای اقیانوس عمیق را روی جهت چپ بگذارید و چرخه ۴-۲-۶ را اجرا کنید.',
  },
  sad: {
    label: 'غمگین',
    cue: 'سنگینی سینه · انرژی پایین',
    reflectionTitle: 'ملایمت بدون اجبار به حل فوری همه‌چیز',
    reflectionNote: 'غم به جای مثبت‌اندیشی اجباری، به ریتم آرام نیاز دارد. گرمای ساده، صدای ملایم یا حضور بدون قضاوت را انتخاب کنید.',
    groundingAction: 'مسیر خلق و سوگ را باز کنید یا با همراه هوش مصنوعی بدون قضاوت گفتگو کنید.',
  },
  overwhelmed: {
    label: 'تحت فشار',
    cue: 'بار شناختی زیاد · اشباع حسی',
    reflectionTitle: 'کاهش میدان توجه به تنها یک قدم بعدی',
    reflectionNote: 'همه‌چیز قرار نیست در همین یک ساعت حل شود. تصمیم‌ها را به برنامه‌ریز هوشمند بسپارید و محرک‌های اضافی را کم کنید.',
    groundingAction: 'کارهای عصر را به بلوک‌های ۱۰ دقیقه‌ای با استراحت کوتاه تقسیم کنید.',
  },
};

export const SOUNDSCAPE_FA: Record<
  SoundscapeId,
  { title: string; subtitle: string; frequencyLabel: string }
> = {
  'forest-rain': {
    title: 'باران جنگل',
    subtitle: 'بارش ملایم روی تاج درختان سرو و سنگ آتشفشانی',
    frequencyLabel: '۴۳۲ هرتز · نویز صورتی باران',
  },
  'deep-ocean': {
    title: 'اقیانوس عمیق',
    subtitle: 'جزر و مد زیرسطحی در گرگ‌ومیش آرام',
    frequencyLabel: '۱۳۶.۱ هرتز · موج عمیق اقیانوسی',
  },
  'night-breeze': {
    title: 'نسیم شبانه',
    subtitle: 'هوای خنک کوهستان در میان شیشه‌های مات',
    frequencyLabel: '۲۸۵ هرتز · جریان نرم هوا',
  },
  'solfeggio-focus': {
    title: 'تمرکز سولفژیو',
    subtitle: 'طنین هارمونیک کوارتز دودی برای وضوح آرام ذهن',
    frequencyLabel: '۵۲۸ هرتز · میدان هارمونیک خالص',
  },
};

export const PATHWAY_FA: Record<
  string,
  {
    title: string;
    groupLabel: string;
    summary: string;
    readTime: string;
    modality: string;
    immediateReset: string;
    selfGuidedSteps: string[];
    clinicianNote: string;
    companionStarterPrompt: string;
  }
> = {
  'mood-disorders': {
    title: 'اختلالات خلقی و چرخه‌های افسردگی',
    groupLabel: 'خلق و احساس',
    summary: 'حمایت برای افت خلق پایدار، بی‌حسی عاطفی، تنظیم ریتم دوقطبی و فعال‌سازی رفتاری بدون احساس گناه.',
    readTime: 'راهنمای ۶ دقیقه‌ای',
    modality: 'فعال‌سازی رفتاری · CBT',
    immediateReset: 'قبل از قضاوت درباره انرژی‌تان، یک کار ۲ دقیقه‌ای بسیار کوچک (باز کردن پرده یا نوشیدن آب خنک) انتخاب کنید.',
    selfGuidedSteps: [
      'در صبح‌های کم‌انرژی، ظرفیت جسمی را از ارزش شخصی جدا کنید.',
      'ساعت خواب و نور صبحگاهی را هم‌زمان با تغییرات خلق پیگیری کنید.',
      'به جای هدف‌های همه‌یاهیچ، تعهدهای بسیار کوچک و کم‌اصطکاک بسازید.',
    ],
    clinicianNote: 'اگر افت خلق بیش از دو هفته ادامه یافت یا ایمنی روزانه را مختل کرد، با متخصص روان‌پزشکی ارتباط بگیرید.',
    companionStarterPrompt: 'مدتی است احساس بی‌انگیزگی و خلقی سنگین دارم. کمکم کن یک قدم بسیار کوچک بردارم.',
  },
  'anxiety-panic': {
    title: 'تنظیم اضطراب و حملات پانیک',
    groupLabel: 'سیستم عصبی و تروما',
    summary: 'آرام‌سازی سریع فیزیولوژیک برای اوج پانیک، اضطراب اجتماعی، نگرانی بدنی و بی‌قراری ذهنی.',
    readTime: 'راهنمای ۵ دقیقه‌ای',
    modality: 'گراندینگ بدنی · ACT',
    immediateReset: 'آه فیزیولوژیک: دو دم کوتاه پشت‌سرهم از بینی و سپس یک بازدم طولانی و آرام از دهان.',
    selfGuidedSteps: [
      'سه بافت فیزیکی که الان با بدنتان در تماس است را نام ببرید.',
      'پیش‌بینی‌های فاجعه‌بار را فقط به عنوان یک فکر ببینید، نه واقعیت قطعی.',
      'یک پنجره نگرانی ۱۰ دقیقه‌ای مشخص برای بعد از ظهر در برنامه‌ریز ثبت کنید.',
    ],
    clinicianNote: 'علائم پانیک ظرف چند دقیقه به اوج می‌رسند و خودبه‌خود فروکش می‌کنند؛ ماندن روی بازدم بازیابی را سریع‌تر می‌کند.',
    companionStarterPrompt: 'قفسه سینه‌ام تنگ شده و افکارم تند می‌چرخند. یک تمرین گراندینگ آرام با هم انجام دهیم؟',
  },
  'trauma-ptsd': {
    title: 'تثبیت تروما و PTSD',
    groupLabel: 'سیستم عصبی و تروما',
    summary: 'ابزارهای پنجره تحمل برای گوش‌به‌زنگی مداوم، فلش‌بک، گسستگی و بازسازی حس امنیت در لحظه حال.',
    readTime: 'راهنمای ۷ دقیقه‌ای',
    modality: 'رویکرد تروماآگاه · آمادگی EMDR',
    immediateReset: 'جهت‌یابی دیداری: سر را به آرامی به چپ و راست بچرخانید و سه شیء خنثی در اتاق را نام ببرید.',
    selfGuidedSteps: [
      'پیش از مرور خاطرات، تمرکز را روی نشانه‌های حسی امن محیط بیرون نگه دارید.',
      'محرک‌ها را واکنش محافظتی سیستم عصبی بدانید، نه ضعف شخصی.',
      'بین کار، استراحت و خواب آیین‌های گذار قابل‌پیش‌بینی بسازید.',
    ],
    clinicianNote: 'پردازش عمیق تروما بهتر است کنار درمانگر متخصص انجام شود؛ این ابزارها برای تثبیت لحظه‌ای هستند.',
    companionStarterPrompt: 'امروز خیلی گوش‌به‌زنگ و مضطربم. کمکم کن به زمان حال برگردم.',
  },
  'stress-burnout': {
    title: 'استرس مزمن و بازیابی فرسودگی',
    groupLabel: 'سیستم عصبی و تروما',
    summary: 'چارچوب‌های تخلیه فشار برای خستگی مراقبان، فرسودگی شغلی، فرسایش مرزها و تحلیل شناختی.',
    readTime: 'راهنمای ۵ دقیقه‌ای',
    modality: 'مدیریت انرژی · مرزبندی',
    immediateReset: '۳ دقیقه از صفحه‌نمایش فاصله بگیرید و هنگام بازدم صدا‌دار، فک و شانه‌ها را رها کنید.',
    selfGuidedSteps: [
      'کارهایی که نیاز به حضور فوری دارند را از موارد قابل تعویق جدا کنید.',
      'بین جلسات سنگین، فاصله ۱۵ دقیقه‌ای غیرقابل مذاکره بگذارید.',
      'از برنامه‌ریز هوشمند برای محافظت خودکار از زمان‌های استراحت کمک بگیرید.',
    ],
    clinicianNote: 'بازیابی از فرسودگی هم جسمی است و هم ذهنی؛ استراحت‌های کوتاه روزانه از جبران آخر هفته موثرترند.',
    companionStarterPrompt: 'کاملاً فرسوده شده‌ام و از همه کارها عقبم. کمک کن امشب را سبک‌تر ببندم.',
  },
  'sleep-disorders': {
    title: 'اختلالات خواب و ترمیم ریتم شبانه‌روزی',
    groupLabel: 'شناخت و خواب',
    summary: 'پروتکل‌های آرام‌سازی مبتنی بر CBT-I برای بی‌خوابی، بیداری نیمه‌شب و افکار مسابقه‌ای شبانه.',
    readTime: 'راهنمای ۶ دقیقه‌ای',
    modality: 'CBT-I · تنظیم صوتی',
    immediateReset: 'صدای اقیانوس عمیق را با ولوم ملایم پخش کنید و ۴۰ دقیقه پیش از خواب نور را کم کنید.',
    selfGuidedSteps: [
      'تختخواب را فقط برای خواب و استراحت نگه دارید، نه حل مسئله.',
      'دو کار باز فردا را پیش از خاموشی چراغ به برنامه‌ریز بسپارید.',
      'اگر پس از ۲۰ دقیقه خوابتان نبرد، در صندلی کم‌نور با صدای آرام بنشینید.',
    ],
    clinicianNote: 'ثابت نگه داشتن ساعت بیداری صبحگاهی ریتم شبانه‌روزی را سریع‌تر از اجبار به زود خوابیدن تنظیم می‌کند.',
    companionStarterPrompt: 'موقع خواب ذهنم مدام کارهای فردا را مرور می‌کند. کمک کن تخلیه‌شان کنم.',
  },
  'ocd-intrusive': {
    title: 'وسواس (OCD) و افکار مزاحم',
    groupLabel: 'شناخت و خواب',
    summary: 'آموزش بدون شرمندگی و حمایت مبتنی بر مواجهه و پیشگیری از پاسخ (ERP) برای افکار ناخواسته و چرخه‌های چک کردن.',
    readTime: 'راهنمای ۷ دقیقه‌ای',
    modality: 'ERP · فراشناختی',
    immediateReset: 'فکر را آرام برچسب بزنید: «متوجه یک فکر مزاحم شدم»، بدون بحث کردن یا خنثی‌سازی آن.',
    selfGuidedSteps: [
      'به یاد بیاورید افکار مزاحم به ارزش‌های مهم شما حمله می‌کنند، نه اینکه نیت واقعی شما باشند.',
      'یک چک کردن اطمینان‌جویانه را ۵ دقیقه به تعویق بیندازید و با ابهام ملایم بمانید.',
      'میل به اجبار را با شفقت مشاهده کنید، نه سرزنش خود.',
    ],
    clinicianNote: 'درمان تخصصی ERP استاندارد طلایی OCD است؛ از افتادن در چرخه اطمینان‌جویی بی‌پایان پرهیز کنید.',
    companionStarterPrompt: 'در یک چرخه چک کردن و افکار تکراری گیر کرده‌ام. کمک کن آرام‌تر با عدم قطعیت بمانم.',
  },
  'relationships-attachment': {
    title: 'روابط و الگوهای دلبستگی',
    groupLabel: 'روابط و هویت',
    summary: 'شفافیت درباره پویایی‌های دلبستگی مضطرب و اجتنابی، گفتگوی ترمیم، مرزهای خانوادگی و احساس تنهایی.',
    readTime: 'راهنمای ۶ دقیقه‌ای',
    modality: 'دلبستگی · ارتباط بدون خشونت',
    immediateReset: 'پیش از پاسخ به یک پیام پرتنش مکث کنید و نیاز واقعی پشت واکنش را شناسایی کنید.',
    selfGuidedSteps: [
      'پیش از گفتگوی سخت، مشاهده عینی را از برداشت ذهنی جدا کنید.',
      'از ساختار «وقتی X اتفاق افتاد، من احساس Y کردم و ممنون می‌شوم Z...» استفاده کنید.',
      'ببینید واکنش استرسی پیش‌فرض شما عقب‌نشینی است یا توضیح بیش از حد.',
    ],
    clinicianNote: 'دلبستگی ایمن از دل ترمیم‌های قابل پیش‌بینی ساخته می‌شود، نه از نبودِ کامل تعارض.',
    companionStarterPrompt: 'می‌خواهم با فردی نزدیک مرز محترمانه‌ای بگذارم بدون اینکه بحث بالا بگیرد.',
  },
  'grief-loss': {
    title: 'سوگ، فقدان و گذارهای زندگی',
    groupLabel: 'خلق و احساس',
    summary: 'همراهی مهربانانه برای سوگواری، جابه‌جایی، دل‌شکستگی و موج‌های غیرخطی اندوه.',
    readTime: 'راهنمای ۶ دقیقه‌ای',
    modality: 'مدل دوگانه سوگ · شفقت',
    immediateReset: 'یک دست را روی قفسه سینه بگذارید و اجازه دهید موج احساس عبور کند بدون عجله برای توضیح.',
    selfGuidedSteps: [
      'بدانید سوگ بین لحظه‌های اندوه و کارهای عادی روزمره در نوسان است.',
      'خاطرات یا سالگردها را با یک آیین کوچک و آگاهانه گرامی بدارید.',
      'اگر سکوت جمعی آرامش‌بخش‌تر از صحبت است، وارد یک اتاق صوتی آرام شوید.',
    ],
    clinicianNote: 'سوگ جدول زمانی ثابتی ندارد؛ بهبودی یعنی ساختن زندگی وسیع‌تر در کنار فقدان.',
    companionStarterPrompt: 'امروز دلم با یادآوری یک فقدان سنگین است و فقط فضای آرامی می‌خواهم.',
  },
  'self-esteem': {
    title: 'عزت‌نفس و آرام‌سازی منتقد درونی',
    groupLabel: 'روابط و هویت',
    summary: 'کاهش کمال‌گرایی، احساس سندرم ایمپاستر و گفتگوی درونی سخت‌گیرانه از طریق شفقت به خود.',
    readTime: 'راهنمای ۵ دقیقه‌ای',
    modality: 'درمان متمرکز بر شفقت · CBT',
    immediateReset: 'بپرسید: «اگر دوست صمیمی‌ام دقیقاً همین اشتباه را کرده بود، با او چطور حرف می‌زدم؟»',
    selfGuidedSteps: [
      'یک نتیجه یا اشتباه مشخص را از هویت کلی خود جدا کنید.',
      'روزانه یک تلاش صادقانه را فارغ از تشویق بیرونی ثبت کنید.',
      'قواعد کمال‌گرایانه («باید»، «همیشه») را به ترجیح‌های نرم تبدیل کنید.',
    ],
    clinicianNote: 'شفقت به خود انگیزه‌ای پایدارتر و سالم‌تر از خودانتقادی خشن ایجاد می‌کند.',
    companionStarterPrompt: 'منتقد درونی‌ام بعد از یک اشتباه کاری خیلی بلند شده. کمک کن بازقاب‌بندیش کنم.',
  },
  'neurodivergence-adhd': {
    title: 'تنوع عصبی و حمایت از ADHD',
    groupLabel: 'شناخت و خواب',
    summary: 'ساختاردهی عملکرد اجرایی، تنظیم محرک‌های حسی، مراقبت از حساسیت به طرد و هم‌کاری بی‌قضاوت.',
    readTime: 'راهنمای ۶ دقیقه‌ای',
    modality: 'ساختاردهی اجرایی · حسی',
    immediateReset: 'فقط یک کار دیداری ۱۰ دقیقه‌ای انتخاب کنید و همراه صدای تمرکز سولفژیو شروع کنید.',
    selfGuidedSteps: [
      'حافظه کاری را به جای نگه داشتن در ذهن، روی فهرست دیداری بیرونی بیاورید.',
      'پروژه‌های مبهم را به اولین اقدام فیزیکی ۱۰ دقیقه‌ای بشکنید.',
      'برای همراهی بدون خجالت از اتاق‌های تمرکز جمعی استفاده کنید.',
    ],
    clinicianNote: 'مغزهای دارای تنوع عصبی با نشانه‌های دیداری کم‌اصطکاک و افق‌های زمانی انعطاف‌پذیر شکوفا می‌شوند.',
    companionStarterPrompt: 'با ADHD الان دچار قفل شدن برای شروع کار هستم. ۲۰ دقیقه بعدی را خیلی ریز خرد کن.',
  },
  'behavioral-habits': {
    title: 'عادت‌های رفتاری و تعادل تکانه‌ها',
    groupLabel: 'خلق و احساس',
    summary: 'تغییر آگاهانه عادت‌ها برای اسکرول شبانه، خوردن هیجانی، چرخه‌های اجتناب و روتین‌های پایدار.',
    readTime: 'راهنمای ۵ دقیقه‌ای',
    modality: 'چرخه عادت · مصاحبه انگیزشی',
    immediateReset: '۹۰ ثانیه روی موج میل بمانید—بدون واکنش فوری ببینید میل دقیقاً کجای بدن حس می‌شود.',
    selfGuidedSteps: [
      'سرنخ پشت عادت خودکار (خستگی، ملال، تنهایی) را شناسایی کنید.',
      'اسکرول آخر شب را با ۵ دقیقه صدای فضایی آرام‌شونده جایگزین کنید.',
      'تداوم‌ها را با ملایمت جشن بگیرید و بابت لغزش‌های گاه‌به‌گاه خود را تنبیه نکنید.',
    ],
    clinicianNote: 'عادت‌ها یک نیاز عاطفی واقعی را پاسخ می‌دهند؛ تغییر پایدار آیین جایگزین می‌سازد.',
    companionStarterPrompt: 'شب‌ها وقتی خسته‌ام مدام اسکرول می‌کنم. کمک کن روتین خواب راحت‌تری بچینم.',
  },
};

export const ROOM_FA: Record<
  string,
  { title: string; topic: string; host: string; region: string; scheduleLabel: string }
> = {
  'room-evening-reset': {
    title: 'تخلیه فشار عصرگاهی آرام',
    topic: 'آرام‌سازی پس از کار · تنفس هدایت‌شده و صدای محیطی',
    host: 'دکتر النا روستووا',
    region: 'زوریخ · جهانی',
    scheduleLabel: 'زنده',
  },
  'room-adhd-doubling': {
    title: 'تمرکز ملایم و هم‌کاری جمعی',
    topic: '۲۵ دقیقه کار بی‌صدا + ۵ دقیقه چک‌این مهربانانه',
    host: 'کنجی تاکاهاشی',
    region: 'توکیو · جهانی',
    scheduleLabel: 'زنده',
  },
  'room-sleep-harbor': {
    title: 'لنگرگاه شب و بی‌خوابی',
    topic: 'داستان‌گویی آرام و صدای فرکانس پایین ساحل',
    host: 'آمارا اوکافور',
    region: 'لندن · جهانی',
    scheduleLabel: 'شروع در ۲۰ دقیقه',
  },
  'room-caregiver-circle': {
    title: 'حلقه مراقبان و فرسودگی',
    topic: 'گفتگوی مشترک درباره مرزهای سالم و استراحت',
    host: 'متئو سیلوا',
    region: 'مادرید · جهانی',
    scheduleLabel: 'روزانه · ۱۹:۰۰ UTC',
  },
};

export const PEER_FA: Record<
  string,
  { name: string; city: string; focusArea: string; bio: string }
> = {
  'peer-sora': {
    name: 'سورا ساتو',
    city: 'اوزاکا، ژاپن',
    focusArea: 'بازیابی فرسودگی و آرامش شبانه',
    bio: 'در حال ساختن مرزهای سالم کاری و آیین دوری از نمایشگر در شب.',
  },
  'peer-lucas': {
    name: 'لوکاس لیندکویست',
    city: 'استکهلم، سوئد',
    focusArea: 'مدیریت اضطراب و پیاده‌روی در نور روز',
    bio: 'تمرین بازنشانی ۱۰ دقیقه‌ای صبحگاهی و تنفس منظم.',
  },
  'peer-nadia': {
    name: 'نادیا بن‌علی',
    city: 'مونترال، کانادا',
    focusArea: 'ریتم ADHD و تمرکز خلاقانه',
    bio: 'اشتراک‌گذاری تجربه‌های صادقانه درباره غلبه بر قفل شروع کار.',
  },
  'peer-diego': {
    name: 'دیگو مورالس',
    city: 'بوگوتا، کلمبیا',
    focusArea: 'بهداشت خواب و صدای فضایی',
    bio: 'میزبان محافل آرام شنیداری ساحلی برای شب‌زنده‌داران.',
  },
  'peer-priya': {
    name: 'پریا نایر',
    city: 'سنگاپور',
    focusArea: 'امنیت روانی در محیط کار',
    bio: 'حامی سیاست‌های استراحت تروماآگاه در تیم‌های بین‌المللی.',
  },
};

export const SOCIAL_POST_FA: Record<
  string,
  { author: string; city: string; content: string; createdAt: string; comments: Record<string, { author: string; text: string; createdAt: string }> }
> = {
  'post-1': {
    author: 'نادیا بن‌علی',
    city: 'مونترال',
    content:
      'دیگر ساعت ۹ شب با خستگی ADHD خودم را مجبور به تمرکز نکردم. گذاشتمش برای ۱۰ دقیقه با تمرکز سولفژیو در صبح فردا—مهربانی با خود همیشه از عذاب وجدان بهتر جواب می‌دهد.',
    createdAt: '۱۴ دقیقه پیش',
    comments: {
      'c-1': {
        author: 'لوکاس لیندکویست',
        text: 'ممنون که این‌قدر صادقانه نوشتی—امشب واقعاً به این یادآوری نیاز داشتم.',
        createdAt: '۸ دقیقه پیش',
      },
    },
  },
  'post-2': {
    author: 'دکتر النا روستووا',
    city: 'زوریخ',
    content:
      'اتاق تخلیه فشار عصرگاهی امشب باز است. دوربین همیشه خاموش است—فقط ۱۵ دقیقه بازدم آرام و صدای باران اگر امروز روز سنگینی بود.',
    createdAt: '۳۲ دقیقه پیش',
    comments: {},
  },
  'post-3': {
    author: 'پریا نایر',
    city: 'سنگاپور',
    content:
      'یادآوری برای هر کسی که احساس فرسودگی دارد: نیاز به فاصله استراحت بین جلسات پشت‌سرهم، نگهداری پایه سیستم عصبی است نه ضعف.',
    createdAt: '۱ ساعت پیش',
    comments: {
      'c-2': {
        author: 'سورا ساتو',
        text: 'امروز دقیقاً به خاطر همین یادآوری دو فاصله ۱۵ دقیقه‌ای آرامش در تقویمم قفل کردم.',
        createdAt: '۴۰ دقیقه پیش',
      },
    },
  },
  'post-4': {
    author: 'لوکاس لیندکویست',
    city: 'استکهلم',
    content:
      'روز هفتم اجرای تنفس ۴-۲-۶ هر وقت اضطراب بالا می‌آید. وقتی با آن نمی‌جنگم، موج‌ها خیلی سریع‌تر می‌گذرند.',
    createdAt: '۲ ساعت پیش',
    comments: {},
  },
};

export const PODCAST_FA: Record<
  string,
  { title: string; speaker: string; topicLabel: string; summary: string }
> = {
  'pod-vagus': {
    title: 'چرا بازدم طولانی‌تر ذهن هوشیار را آرام می‌کند',
    speaker: 'دکتر هانا مرسر · روان‌شناس بالینی',
    topicLabel: 'علم سیستم عصبی',
    summary: 'توضیح روشن آریتمی سینوسی تنفسی و بازیابی ۹۰ ثانیه‌ای از اضطراب.',
  },
  'pod-perfectionism': {
    title: 'رها کردن گفتگوی درونی همه‌یاهیچ',
    speaker: 'طارق المنصور · درمانگر شناختی',
    topicLabel: 'عزت‌نفس و فرسودگی',
    summary: 'چطور نقطه‌های کوچک «به اندازه کافی خوب» حرکت را در زمان خستگی برمی‌گردانند.',
  },
  'pod-grief': {
    title: 'جا باز کردن برای سوگ غیرخطی',
    speaker: 'کلر بومونت · مشاور سوگ',
    topicLabel: 'سوگ و فقدان',
    summary: 'تجربه صداهای جامعه درباره حمل لطافت و زندگی روزمره در کنار هم.',
  },
  'pod-sleep': {
    title: 'بستن پرونده‌های باز ذهن قبل از نیمه‌شب',
    speaker: 'دکتر آرجون مهتا · متخصص خواب',
    topicLabel: 'خواب و ریتم شبانه‌روزی',
    summary: 'استفاده از فهرست بیرونی کارهای فردا برای کاهش کورتیزول شبانه پیش از خواب.',
  },
};

export const GRATITUDE_FA: Record<
  string,
  { message: string; region: string; createdAt: string }
> = {
  'grat-1': {
    message: 'بالاخره از مدیرم خواستم یک ددلاین را جابه‌جا کند به جای اینکه تا ۲ صبح بیدار بمانم. سینه‌ام امشب سبک‌تر است.',
    region: 'تورنتو',
    createdAt: '۱۲ دقیقه پیش',
  },
  'grat-2': {
    message: 'به هر کسی که الان بیدار است و احساس فشار می‌کند: مجبور نیستی کل امسال را امشب حل کنی. فقط از همین دقیقه عبور کن.',
    region: 'سئول',
    createdAt: '۲۸ دقیقه پیش',
  },
  'grat-3': {
    message: 'چای گرم ریختم، زیر باران در بالکن ایستادم و ۵ دقیقه بدون دست زدن به گوشی به باران جنگل گوش دادم.',
    region: 'آمستردام',
    createdAt: '۱ ساعت پیش',
  },
  'grat-4': {
    message: 'اولین هفته حضور در اتاق تمرکز بی‌صدا و بالاخره پیش‌نویس پایان‌نامه‌ام را بدون احساس شرم تمام کردم.',
    region: 'سائوپائولو',
    createdAt: '۲ ساعت پیش',
  },
};

export const STORYBOARD_FA: Record<
  number,
  { title: string; userGoal: string; emotionalShift: string }
> = {
  1: {
    title: 'ورود و سنجش حال‌وهوا',
    userGoal: 'نام‌گذاری وضعیت احساسی در چند ثانیه بدون پر کردن فرم‌های طولانی.',
    emotionalShift: 'تنش پراکنده ← دیده شدن و جهت‌گیری ملایم',
  },
  2: {
    title: 'جستجوی سریع مسیر بالینی',
    userGoal: 'یافتن حمایت علمی برای چالش دقیق (اضطراب، فرسودگی، ADHD، خواب) با ۱ تا ۲ لمس.',
    emotionalShift: 'سردرگمی و برچسب ← درک شفاف و قابل اجرا',
  },
  3: {
    title: 'صدای سه‌بعدی و آرام‌سازی',
    userGoal: 'کاهش سریع برانگیختگی عصبی با صدای سه‌بعدی بدون نیاز به هدست VR.',
    emotionalShift: 'سیستم عصبی پرتنش ← حضور بدنی آرام',
  },
  4: {
    title: 'همراه هوشمند و یادآور',
    userGoal: 'گفتگو درباره دغدغه‌ها و تبدیل آن‌ها به یادآورهای ملایم در برنامه روزانه.',
    emotionalShift: 'فشار ذهنی ← حمایت‌شده و با ریتم واقعی',
  },
  5: {
    title: 'دیوار قدردانی و کلاب صوتی',
    userGoal: 'احساس اتصال امن به هم‌مسیرهای جهانی از طریق کلاب‌های صوتی، پادکست و یادداشت‌های مهربانی.',
    emotionalShift: 'انزوا ← گرمای انسانی مشترک و تعلق',
  },
};

export const QUICK_POST_STARTERS: {
  id: string;
  labelEn: string;
  labelFa: string;
  contentEn: string;
  contentFa: string;
  category: SocialPostCategory;
  role: PeerRole;
}[] = [
  {
    id: 'starter-slow',
    labelEn: 'Slowed Down Today',
    labelFa: 'امروز آرام‌تر شدم',
    contentEn:
      'Paused for a 4-2-6 breathing check-in between busy tasks and protected 10 minutes of quiet.',
    contentFa:
      'بین کارهای شلوغ مکث کردم، یک تنفس ۴-۲-۶ انجام دادم و ۱۰ دقیقه سکوت برای خودم نگه داشتم.',
    category: 'Check-In',
    role: 'Peer',
  },
  {
    id: 'starter-win',
    labelEn: 'Small Milestone',
    labelFa: 'دستاورد کوچک',
    contentEn:
      'Kept a gentle boundary today and logged off on time without guilt.',
    contentFa:
      'امروز یک مرز سالم را حفظ کردم و سر وقت بدون عذاب وجدان کار را تمام کردم.',
    category: 'Milestone',
    role: 'Support Seeker',
  },
  {
    id: 'starter-advocacy',
    labelEn: 'Rest Advocacy',
    labelFa: 'حمایت از استراحت',
    contentEn:
      'Healthy teams normalize recovery breaks before burnout sets in.',
    contentFa:
      'تیم‌های سالم پیش از رسیدن به فرسودگی، استراحت‌های کوتاه را عادی و ضروری می‌دانند.',
    category: 'Advocacy',
    role: 'Advocate',
  },
];

export const QUICK_REPLY_CHIPS: {
  id: string;
  labelEn: string;
  labelFa: string;
  textEn: string;
  textFa: string;
}[] = [
  {
    id: 'reply-warmth',
    labelEn: 'Sending warmth',
    labelFa: 'ارسال گرما و همدلی',
    textEn: 'Sending calm warmth your way today.',
    textFa: 'امروز گرما و آرامش زیادی برایت می‌فرستم.',
  },
  {
    id: 'reply-proud',
    labelEn: 'Proud of you',
    labelFa: 'بهت افتخار می‌کنم',
    textEn: 'Proud of you for honoring your pace.',
    textFa: 'بابت احترام گذاشتن به ریتم خودت بهت افتخار می‌کنم.',
  },
  {
    id: 'reply-not-alone',
    labelEn: 'Not alone',
    labelFa: 'تنها نیستی',
    textEn: 'You are not carrying this alone.',
    textFa: 'این بار را به تنهایی حمل نمی‌کنی.',
  },
];

export const WALL_QUICK_NOTES: {
  id: string;
  labelEn: string;
  labelFa: string;
  messageEn: string;
  messageFa: string;
  theme: GratitudePost['theme'];
}[] = [
  {
    id: 'wall-breath',
    labelEn: 'Quiet Breath',
    labelFa: 'نفس آرام',
    messageEn: 'Grateful for pausing to take three slow breaths before rushing.',
    messageFa: 'قدردان این هستم که پیش از عجله، برای سه نفس عمیق مکث کردم.',
    theme: 'Gratitude',
  },
  {
    id: 'wall-warmth',
    labelEn: 'Send Warmth',
    labelFa: 'ارسال مهربانی',
    messageEn: 'Sending gentle warmth to anyone feeling tired or anxious tonight.',
    messageFa: 'ارسال گرمای ملایم برای هر کسی که امشب خسته یا مضطرب است.',
    theme: 'Encouragement',
  },
  {
    id: 'wall-win',
    labelEn: 'Small Win',
    labelFa: 'پیروزی کوچک',
    messageEn: 'Quiet win: I honored my energy limit and stepped away from screens.',
    messageFa: 'پیروزی آرام: به حد انرژی‌ام احترام گذاشتم و از صفحه‌نمایش فاصله گرفتم.',
    theme: 'Quiet Win',
  },
];

export function localizePathway(pathway: ClinicalPathway, lang: LocaleCode): ClinicalPathway {
  if (lang === 'en') return pathway;
  const fa = PATHWAY_FA[pathway.id];
  if (!fa) return pathway;
  return { ...pathway, ...fa };
}

export function localizeMood(id: MoodId, lang: LocaleCode, fallback: {
  label: string;
  cue: string;
  reflectionTitle: string;
  reflectionNote: string;
  groundingAction: string;
}) {
  return lang === 'fa' ? MOOD_FA[id] ?? fallback : fallback;
}

export function localizeScheduleItem(item: ScheduleItem, lang: LocaleCode): ScheduleItem {
  if (lang === 'en') return item;
  const knownTitles: Record<string, { title: string; timeSlot: string }> = {
    'Evening Unwind': { title: 'آرام‌سازی عصرگاهی', timeSlot: 'امروز · ۲۱:۳۰' },
    'Breath Reset': { title: 'تنظیم تنفس', timeSlot: 'فردا · ۱۰:۰۰' },
    'Breathing Reminder': { title: 'یادآور تنفس آرام', timeSlot: 'امروز · ۱۵:۰۰' },
    'Evening Check-In': { title: 'چک‌این شبانه', timeSlot: 'امشب · ۲۱:۳۰' },
    'Morning Light': { title: 'شروع آرام صبح', timeSlot: 'فردا · ۰۸:۳۰' },
    'Screen-Off & Deep Ocean Wind-Down': {
      title: 'خاموشی نمایشگر و صدای اقیانوس',
      timeSlot: 'امشب · ۲۲:۱۵',
    },
    '90-Second Physiological Sigh Reset': {
      title: 'ریست ۹۰ ثانیه‌ای آه فیزیولوژیک',
      timeSlot: '۱۵ دقیقه دیگر',
    },
    '10-Min Single-Task + 5-Min Unplug': {
      title: '۱۰ دقیقه تک‌کار + ۵ دقیقه استراحت',
      timeSlot: 'امروز · ۱۵:۳۰',
    },
    'Gentle Evening Reflection Check-In': {
      title: 'چک‌این ملایم عصرگاهی',
      timeSlot: 'فردا · ۱۹:۰۰',
    },
    'Mindful Midday Pause & Check-In': {
      title: 'مکث آگاهانه نیمروز',
      timeSlot: 'فردا · ۱۲:۳۰',
    },
  };
  const mapped = knownTitles[item.title];
  if (!mapped) return item;
  const isCustomSlot =
    item.timeSlot.includes('(+1h)') ||
    !['Today · 9:30 PM', 'Tomorrow · 10:00 AM', 'Today · 3:00 PM', 'Tonight · 9:30 PM', 'Tomorrow · 8:30 AM', 'Tonight · 22:15', 'In 15 mins', 'Today · 15:30', 'Tomorrow · 19:00', 'Tomorrow · 12:30'].includes(
      item.timeSlot,
    );
  return {
    ...item,
    title: mapped.title,
    timeSlot: isCustomSlot ? item.timeSlot : mapped.timeSlot,
  };
}

export function localizeRoom(room: AudioRoom, lang: LocaleCode): AudioRoom {
  if (lang === 'en') return room;
  const fa = ROOM_FA[room.id];
  if (!fa) {
    return {
      ...room,
      host: room.host === 'You (Facilitator)' ? UI_STRINGS.fa.social.youFacilitator : room.host,
      region: room.region === 'Global' ? 'جهانی' : room.region,
      scheduleLabel: room.scheduleLabel === 'Live Now' ? 'زنده' : room.scheduleLabel,
    };
  }
  return { ...room, ...fa };
}

export function localizePeer(peer: SupportPeer, lang: LocaleCode): SupportPeer {
  if (lang === 'en') return peer;
  const fa = PEER_FA[peer.id];
  if (!fa) return peer;
  return { ...peer, ...fa };
}

export function localizeSocialPost(post: SocialPost, lang: LocaleCode): SocialPost {
  if (lang === 'en') return post;
  const fa = SOCIAL_POST_FA[post.id];
  const localizedComments = post.comments.map((comment) => {
    const cFa = fa?.comments[comment.id];
    if (cFa) return { ...comment, ...cFa };
    return {
      ...comment,
      author: comment.author === 'You' ? UI_STRINGS.fa.social.youAuthor : comment.author,
      createdAt: comment.createdAt === 'Just now' ? UI_STRINGS.fa.social.justNow : comment.createdAt,
    };
  });
  if (!fa) {
    return {
      ...post,
      author: post.author === 'You' ? UI_STRINGS.fa.social.youAuthor : post.author,
      city: post.city === 'Global Circle' ? UI_STRINGS.fa.social.globalCircle : post.city,
      createdAt: post.createdAt === 'Just now' ? UI_STRINGS.fa.social.justNow : post.createdAt,
      comments: localizedComments,
    };
  }
  return {
    ...post,
    author: fa.author,
    city: fa.city,
    content: fa.content,
    createdAt: fa.createdAt,
    comments: localizedComments,
  };
}

export function localizeGratitudePost(post: GratitudePost, lang: LocaleCode): GratitudePost {
  if (lang === 'en') return post;
  const fa = GRATITUDE_FA[post.id];
  if (!fa) {
    return {
      ...post,
      region: post.region === 'Global Circle' ? UI_STRINGS.fa.social.globalCircle : post.region,
      createdAt: post.createdAt === 'Just now' ? UI_STRINGS.fa.social.justNow : post.createdAt,
    };
  }
  return { ...post, ...fa };
}

export function localizeStoryboardStep(step: StoryboardStep, lang: LocaleCode): StoryboardStep {
  if (lang === 'en') return step;
  const fa = STORYBOARD_FA[step.stageNumber];
  if (!fa) return step;
  return { ...step, ...fa };
}

export function localizeFriendStatus(status: FriendStatus, lang: LocaleCode): string {
  const s = UI_STRINGS[lang].social;
  if (status === 'connected') return s.friendConnected;
  if (status === 'pending') return s.friendPending;
  if (status === 'incoming') return EXTRA_STRINGS[lang].social.friendIncoming;
  return s.friendAdd;
}
