import { FriendAction, LocaleCode, PathwayCategoryGroup } from '../types/mindsync';

/**
 * Strings for the check-in, professional-support, audio-mute and friend-request
 * features. Kept next to (not inside) translations.ts so the large dictionary
 * stays untouched.
 */
export interface ExtraStrings {
  nav: { urgentHelp: string };
  hero: {
    greeting: { morning: string; afternoon: string; evening: string };
    greetingLine: (greeting: string) => string;
    headline: string;
    body: string;
    primaryCta: string;
    secondaryCta: string;
    reassurance: string;
  };
  report: {
    heading: string;
    body: string;
    footerLabel: string;
    footerHint: string;
    open: string;
    download: string;
    copy: string;
    copied: string;
    copyFailed: string;
    copiedHint: string;
    copyFailedHint: string;
    statusHeading: string;
    statusBody: string;
    statusNote: string;
    note: string;
  };
  hub: {
    muteAudio: string;
    unmuteAudio: string;
    audioUnsupported: string;
    audioStartFailed: string;
    breathLegend: string;
    breathCycles: (n: number) => string;
    openUrgentHelp: string;
  };
  checkIn: {
    heading: string;
    subheading: string;
    moodGroup: string;
    noteLabel: string;
    notePlaceholder: string;
    saveBtn: string;
    updateBtn: string;
    savedMsg: string;
    todayDone: string;
    todayPending: string;
    streak: (n: number) => string;
    historyHeading: string;
    emptyHistory: string;
    noEntryDay: string;
    reminderHeading: string;
    reminderToggle: string;
    reminderTime: string;
    reminderOn: (time: string) => string;
    reminderOff: string;
    reminderBanner: string;
    reminderDismiss: string;
    notifGranted: string;
    notifDenied: string;
    notifUnsupported: string;
    notifTitle: string;
    notifBody: string;
    clearHistory: string;
    clearConfirm: string;
    cleared: string;
    storageError: string;
    privacy: string;
    vaultHeading: string;
    vaultIntro: string;
    vaultStateOff: string;
    vaultStateLocked: string;
    vaultStateUnlocked: string;
    vaultConsent: string;
    vaultPassphrase: string;
    vaultPassphraseHint: string;
    vaultEnable: string;
    vaultUnlock: string;
    vaultLock: string;
    vaultExport: string;
    vaultLockedHint: string;
    vaultError: string;
    vaultExported: string;
    vaultPrivacy: string;
  };
  support: {
    heading: string;
    intro: string;
    wellnessBadge: string;
    clinicalBadge: string;
    wellnessNote: string;
    clinicalNote: string;
    urgentTitle: string;
    urgentBody: string;
    urgentSteps: string[];
    urgentFind: string;
    levelsHeading: string;
    levels: { title: string; body: string }[];
    whoLabel: string;
    professional: Record<Exclude<PathwayCategoryGroup, 'all'>, string>;
    detailHeading: string;
    prepToggle: string;
    prepQuestions: string[];
    prepCopy: string;
    prepCopied: string;
    prepCopyFailed: string;
    prepTitle: (pathway: string) => string;
    disclaimer: string;
  };
  social: {
    empty: string;
    privacyNote: string;
    roomsNote: string;
    friendIncoming: string;
    friendRequestSent: string;
    friendCancel: string;
    friendAccept: string;
    friendDecline: string;
    friendRemove: string;
    notice: Record<FriendAction, (name: string) => string>;
    narrationOn: string;
    narrationOff: string;
  };
}

export const EXTRA_STRINGS: Record<LocaleCode, ExtraStrings> = {
  en: {
    nav: { urgentHelp: 'Urgent help' },
    hero: {
      greeting: { morning: 'morning', afternoon: 'afternoon', evening: 'evening' },
      greetingLine: (greeting) => `Good ${greeting}. You do not have to explain anything.`,
      headline: 'A quieter place to come back to yourself.',
      body: 'One short check-in, a slow 4-2-6 breath, and a soundscape you can shape. Nothing to prove, nothing to finish.',
      primaryCta: 'Start a 60-second check-in',
      secondaryCta: 'Just breathe',
      reassurance: 'Private by design: your notes and moods stay in this browser.',
    },
    report: {
      heading: 'Phase 13 review',
      body: 'An independent audit of this prototype: 14 scored dimensions, the ten biggest weaknesses, the roadmap and the vision, written in plain text.',
      footerLabel: 'Phase 13 review',
      footerHint: 'Independent audit · .txt · Persian',
      open: 'Open report',
      download: 'Download .txt',
      copy: 'Copy report',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      copiedHint: 'The whole report is on your clipboard now.',
      copyFailedHint: 'The browser blocked the copy. Open the report and copy it there instead.',
      statusHeading: 'Phase 2 status',
      statusBody:
        'Where the design system, accessibility, CI and 3D work stand right now, with what is verified and what is still pending.',
      statusNote: 'Prepared from the repository and CI evidence. Persian, plain text.',
      note: 'A static text file. It holds no personal data and nothing is tracked.',
    },
    hub: {
      muteAudio: 'Mute',
      unmuteAudio: 'Unmute',
      audioUnsupported: 'Audio is not supported in this browser.',
      audioStartFailed: 'Audio could not start. Check your device volume and browser permissions, then try again.',
      breathLegend: 'Inhale 4s · Hold 2s · Exhale 6s',
      breathCycles: (n) => `${n} full ${n === 1 ? 'cycle' : 'cycles'}`,
      openUrgentHelp: 'Open urgent help',
    },
    checkIn: {
      heading: 'Daily check-in',
      subheading: 'Pick the feeling closest to now. Entries are saved only in this browser.',
      moodGroup: "Today's mood",
      noteLabel: 'Optional note',
      notePlaceholder: 'A few words about today (optional)...',
      saveBtn: 'Save check-in',
      updateBtn: "Update today's check-in",
      savedMsg: 'Saved for today. Thank you for checking in.',
      todayDone: "Today's check-in is done",
      todayPending: 'Not checked in yet today',
      streak: (n) => (n === 0 ? 'Start a streak today' : `${n}-day streak`),
      historyHeading: 'Last 7 days',
      emptyHistory: 'No check-ins yet. Your first one takes ten seconds.',
      noEntryDay: 'no check-in',
      reminderHeading: 'Daily reminder',
      reminderToggle: 'Remind me to check in',
      reminderTime: 'Reminder time',
      reminderOn: (time) => `Reminder set for ${time} each day while this page is open.`,
      reminderOff: 'Reminder is off.',
      reminderBanner: 'Time for your daily check-in',
      reminderDismiss: 'Dismiss',
      notifGranted: 'Browser notifications are on.',
      notifDenied: 'Browser notifications are blocked, so you will see an in-page reminder instead.',
      notifUnsupported: 'Browser notifications are not supported, so you will see an in-page reminder instead.',
      notifTitle: 'Daily check-in',
      notifBody: 'Take a moment to check in with yourself.',
      clearHistory: 'Delete history',
      clearConfirm: 'Delete all check-in history, the reminder and any locked journal from this device?',
      cleared: 'Check-in history deleted from this device.',
      storageError: 'Your browser blocked saving. This check-in will be lost when you close the page.',
      privacy: 'Private by design: nothing here is uploaded.',
      vaultHeading: 'Journal lock',
      vaultIntro:
        'Optionally lock your check-in history and notes with a passphrase. The passphrase is never stored, so only you can open the history.',
      vaultStateOff: 'Not locked',
      vaultStateLocked: 'Locked',
      vaultStateUnlocked: 'Unlocked',
      vaultConsent:
        'I understand that if I forget the passphrase, the locked history cannot be recovered.',
      vaultPassphrase: 'Passphrase',
      vaultPassphraseHint:
        'At least 8 characters. Keep it somewhere safe: it cannot be reset without losing the locked history.',
      vaultEnable: 'Lock history',
      vaultUnlock: 'Unlock history',
      vaultLock: 'Lock again',
      vaultExport: 'Export my data',
      vaultLockedHint: 'Your history is locked. Enter the passphrase to read it.',
      vaultError: 'The passphrase did not match, or this browser could not store the lock.',
      vaultExported: 'Downloaded. The file stays encrypted and needs the passphrase to be read.',
      vaultPrivacy:
        'The passphrase stays in memory only. Locked data lives in this browser and never reaches a server.',
    },
    support: {
      heading: 'Professional & clinical support',
      intro: 'Know which kind of help you are looking at: everyday wellness guidance or care from a licensed professional.',
      wellnessBadge: 'General wellness guidance',
      clinicalBadge: 'Professional clinical support',
      wellnessNote: 'Self-guided tools, breathing and routines. They support everyday wellbeing and do not diagnose or treat any condition.',
      clinicalNote: 'Assessment, diagnosis, therapy and medication come from licensed professionals such as psychiatrists, psychologists and physicians.',
      urgentTitle: 'In immediate danger, or thinking about harming yourself?',
      urgentBody: 'This app is not an emergency service. Please reach a real person right now.',
      urgentSteps: [
        'Call your local emergency number, or go to the nearest emergency department.',
        'Contact a crisis line in your country. Many are free and open around the clock.',
        'Stay with someone you trust and tell them how you feel.',
      ],
      urgentFind: 'Find a crisis helpline in your country (findahelpline.com)',
      levelsHeading: 'How quickly should I reach a professional?',
      levels: [
        {
          title: 'Emergency · right now',
          body: 'Immediate danger, thoughts of ending your life, or harming yourself or others. Call your local emergency number.',
        },
        {
          title: 'Urgent · within 24-48 hours',
          body: 'Symptoms getting worse, panic that keeps returning, several nights without sleep, or you cannot cope at work or home. Contact a doctor, psychiatrist or mental health service.',
        },
        {
          title: 'Routine · within weeks',
          body: 'Low mood, worry, sleep or focus difficulties lasting more than two weeks, or patterns you want to understand. Book a licensed psychologist, therapist or your family doctor.',
        },
      ],
      whoLabel: 'Who can help',
      professional: {
        emotional: 'Psychiatrist (diagnosis and medication) or clinical psychologist (therapy).',
        'nervous-system': 'Clinical psychologist or trauma-informed therapist; a psychiatrist if panic or flashbacks are frequent.',
        'cognitive-sleep': 'Family doctor or sleep clinic for sleep; psychiatrist or psychologist for ADHD, OCD and thinking patterns.',
        'connection-identity': 'Licensed counselor, couples or family therapist, or a grief counselor.',
      },
      detailHeading: 'Professional clinical support',
      prepToggle: 'Prepare for an appointment',
      prepQuestions: [
        'What have I noticed, and since when?',
        'How does it affect my sleep, work and relationships?',
        'What have I already tried, and did it help?',
        'What medicines or supplements do I take?',
      ],
      prepCopy: 'Copy notes template',
      prepCopied: 'Copied. Paste it into your notes app.',
      prepCopyFailed: 'Copy was blocked by your browser. Select the questions above instead.',
      prepTitle: (pathway) => `Appointment notes: ${pathway}`,
      disclaimer: 'This app is not a medical device and does not replace professional care.',
    },
    social: {
      empty: 'Nothing here yet.',
      privacyNote: 'Demo community: posts, replies and notes stay in this browser session and are not uploaded. Please do not share personal or identifying details.',
      roomsNote: 'Practice rooms: they are simulated on this device. No microphone is used and no audio is sent.',
      friendIncoming: 'Wants to connect',
      friendRequestSent: 'Request sent',
      friendCancel: 'Cancel request',
      friendAccept: 'Accept',
      friendDecline: 'Decline',
      friendRemove: 'Remove',
      notice: {
        send: (n) => `Friend request sent to ${n}.`,
        cancel: (n) => `Request to ${n} cancelled.`,
        accept: (n) => `You are now connected with ${n}.`,
        decline: (n) => `Request from ${n} declined.`,
        remove: (n) => `${n} removed from your connections.`,
      },
      narrationOn: 'Episodes play as a spoken narration of each summary, using your device voice.',
      narrationOff: 'Spoken narration is not supported in this browser, so only the progress timeline plays.',
    },
  },
  fa: {
    nav: { urgentHelp: 'کمک فوری' },
    hero: {
      greeting: { morning: 'صبح', afternoon: 'بعدازظهر', evening: 'شب' },
      greetingLine: (greeting) => `روز ${greeting} بخیر. لازم نیست چیزی توضیح بدهید.`,
      headline: 'جایی آرام‌تر برای بازگشت به خودتان.',
      body: 'یک چک‌این کوتاه، یک نفس آرام ۴-۲-۶ و صدایی که خودتان شکل می‌دهید. نه چیزی برای اثبات، نه چیزی برای تمام‌کردن.',
      primaryCta: 'شروع چک‌این ۶۰ ثانیه‌ای',
      secondaryCta: 'فقط نفس بکش',
      reassurance: 'محرمانه از پایه: یادداشت‌ها و حال‌وهوای شما در همین مرورگر می‌ماند.',
    },
    report: {
      heading: 'گزارش بازبینی فاز ۱۳',
      body: 'ممیزی مستقل این نمونه: ۱۴ محور امتیازدهی‌شده، ده ضعف بزرگ، نقشه راه و چشم‌انداز، به متن ساده.',
      footerLabel: 'گزارش فاز ۱۳',
      footerHint: 'ممیزی مستقل · .txt · فارسی',
      open: 'باز کردن گزارش',
      download: 'دانلود .txt',
      copy: 'کپی گزارش',
      copied: 'کپی شد',
      copyFailed: 'کپی نشد',
      copiedHint: 'کل گزارش اکنون در کلیپ‌بورد شماست.',
      copyFailedHint: 'مرورگر کپی را مسدود کرد. گزارش را باز کنید و از همان‌جا کپی کنید.',
      statusHeading: 'وضعیت فاز ۲',
      statusBody:
        'جایگاه فعلی سیستم طراحی، دسترس‌پذیری، CI و کار سه‌بعدی؛ با آنچه تأیید شده و آنچه هنوز در انتظار است.',
      statusNote: 'بر پایه شواهد مخزن و CI. فارسی، متن ساده.',
      note: 'یک فایل متنی ثابت. هیچ داده شخصی ندارد و هیچ چیزی ردیابی نمی‌شود.',
    },
    hub: {
      muteAudio: 'بی‌صدا',
      unmuteAudio: 'پخش صدا',
      audioUnsupported: 'این مرورگر از پخش صدا پشتیبانی نمی‌کند.',
      audioStartFailed: 'پخش صدا شروع نشد. صدای دستگاه و مجوزهای مرورگر را بررسی کنید و دوباره تلاش کنید.',
      breathLegend: 'دم ۴ ثانیه · نگه‌داشتن ۲ ثانیه · بازدم ۶ ثانیه',
      breathCycles: (n) => `${n} چرخه کامل`,
      openUrgentHelp: 'باز کردن کمک فوری',
    },
    checkIn: {
      heading: 'چک‌این روزانه',
      subheading: 'حسی را که الان به شما نزدیک‌تر است انتخاب کنید. داده‌ها فقط در همین مرورگر ذخیره می‌شوند.',
      moodGroup: 'حال امروز',
      noteLabel: 'یادداشت اختیاری',
      notePlaceholder: 'چند کلمه درباره امروز (اختیاری)...',
      saveBtn: 'ذخیره چک‌این',
      updateBtn: 'به‌روزرسانی چک‌این امروز',
      savedMsg: 'برای امروز ذخیره شد. ممنون که به خودتان سر زدید.',
      todayDone: 'چک‌این امروز انجام شده است',
      todayPending: 'امروز هنوز چک‌این نکرده‌اید',
      streak: (n) => (n === 0 ? 'امروز یک رشته را شروع کنید' : `رشته ${n} روزه`),
      historyHeading: '۷ روز اخیر',
      emptyHistory: 'هنوز چک‌اینی ثبت نشده است. اولین بار فقط ده ثانیه طول می‌کشد.',
      noEntryDay: 'بدون چک‌این',
      reminderHeading: 'یادآور روزانه',
      reminderToggle: 'برای چک‌این به من یادآوری کن',
      reminderTime: 'زمان یادآور',
      reminderOn: (time) => `یادآور هر روز ساعت ${time}، تا وقتی این صفحه باز است، فعال است.`,
      reminderOff: 'یادآور خاموش است.',
      reminderBanner: 'وقت چک‌این روزانه شماست',
      reminderDismiss: 'بستن',
      notifGranted: 'اعلان‌های مرورگر روشن است.',
      notifDenied: 'اعلان‌های مرورگر مسدود است، بنابراین یادآور درون صفحه نمایش داده می‌شود.',
      notifUnsupported: 'اعلان‌های مرورگر پشتیبانی نمی‌شود، بنابراین یادآور درون صفحه نمایش داده می‌شود.',
      notifTitle: 'چک‌این روزانه',
      notifBody: 'لحظه‌ای به حال خودتان سر بزنید.',
      clearHistory: 'حذف تاریخچه',
      clearConfirm: 'همه تاریخچه چک‌این، یادآور و هر دفترچه قفل‌شده از این دستگاه حذف شود؟',
      cleared: 'تاریخچه چک‌این از این دستگاه حذف شد.',
      storageError: 'مرورگر شما ذخیره‌سازی را مسدود کرد. این چک‌این با بستن صفحه از بین می‌رود.',
      privacy: 'محرمانه از پایه: هیچ چیزی در اینجا بارگذاری نمی‌شود.',
      vaultHeading: 'قفل دفترچه',
      vaultIntro:
        'می‌توانید تاریخچه چک‌این و یادداشت‌ها را با یک گذرواژه قفل کنید. گذرواژه ذخیره نمی‌شود، بنابراین تنها شما می‌توانید تاریخچه را باز کنید.',
      vaultStateOff: 'قفل نیست',
      vaultStateLocked: 'قفل است',
      vaultStateUnlocked: 'باز است',
      vaultConsent:
        'می‌دانم اگر گذرواژه را فراموش کنم، تاریخچه قفل‌شده قابل بازیابی نیست.',
      vaultPassphrase: 'گذرواژه',
      vaultPassphraseHint:
        'حداقل ۸ نویسه. آن را جای امنی نگه دارید: بدون از دست دادن تاریخچه قفل‌شده قابل بازنشانی نیست.',
      vaultEnable: 'قفل کردن تاریخچه',
      vaultUnlock: 'باز کردن تاریخچه',
      vaultLock: 'قفل دوباره',
      vaultExport: 'خروجی گرفتن از داده‌های من',
      vaultLockedHint: 'تاریخچه شما قفل است. برای خواندن آن گذرواژه را وارد کنید.',
      vaultError: 'گذرواژه مطابقت نداشت یا این مرورگر نتوانست قفل را ذخیره کند.',
      vaultExported: 'دانلود شد. فایل رمزنگاری‌شده می‌ماند و برای خواندن به گذرواژه نیاز دارد.',
      vaultPrivacy:
        'گذرواژه فقط در حافظه می‌ماند. داده قفل‌شده در همین مرورگر است و هرگز به سرور نمی‌رود.',
    },
    support: {
      heading: 'پشتیبانی تخصصی و بالینی',
      intro: 'بدانید با چه نوع کمکی روبه‌رو هستید: راهنمایی سلامت روزمره یا مراقبت از یک متخصص دارای مجوز.',
      wellnessBadge: 'راهنمایی عمومی سلامت',
      clinicalBadge: 'پشتیبانی تخصصی بالینی',
      wellnessNote: 'ابزارهای خودیار، تنفس و روتین‌ها. این‌ها از آرامش روزمره پشتیبانی می‌کنند و هیچ اختلالی را تشخیص یا درمان نمی‌کنند.',
      clinicalNote: 'ارزیابی، تشخیص، روان‌درمانی و دارو را متخصصان دارای مجوز مانند روان‌پزشک، روان‌شناس و پزشک انجام می‌دهند.',
      urgentTitle: 'در خطر فوری هستید یا به آسیب زدن به خودتان فکر می‌کنید؟',
      urgentBody: 'این برنامه خدمات اورژانس نیست. همین الان با یک انسان واقعی تماس بگیرید.',
      urgentSteps: [
        'با شماره اورژانس محل زندگی‌تان تماس بگیرید یا به نزدیک‌ترین اورژانس بروید.',
        'با یک خط بحران در کشورتان تماس بگیرید. بسیاری رایگان و شبانه‌روزی هستند.',
        'کنار فردی که به او اعتماد دارید بمانید و حالتان را به او بگویید.',
      ],
      urgentFind: 'پیدا کردن خط بحران در کشور شما (findahelpline.com)',
      levelsHeading: 'چقدر سریع باید به متخصص مراجعه کنم؟',
      levels: [
        {
          title: 'اورژانسی · همین الان',
          body: 'خطر فوری، فکر پایان دادن به زندگی، یا آسیب زدن به خود یا دیگران. با شماره اورژانس محل زندگی‌تان تماس بگیرید.',
        },
        {
          title: 'فوری · ظرف ۲۴ تا ۴۸ ساعت',
          body: 'بدتر شدن علائم، پانیک‌های مکرر، چند شب بی‌خوابی، یا ناتوانی در کار و زندگی. با پزشک، روان‌پزشک یا مرکز سلامت روان تماس بگیرید.',
        },
        {
          title: 'عادی · ظرف چند هفته',
          body: 'خلق پایین، نگرانی، مشکل خواب یا تمرکز بیش از دو هفته، یا الگوهایی که می‌خواهید بهتر بشناسید. از روان‌شناس، درمانگر یا پزشک خانوادگی وقت بگیرید.',
        },
      ],
      whoLabel: 'چه کسی می‌تواند کمک کند',
      professional: {
        emotional: 'روان‌پزشک (تشخیص و دارو) یا روان‌شناس بالینی (روان‌درمانی).',
        'nervous-system': 'روان‌شناس بالینی یا درمانگر آشنا با تروما؛ در پانیک یا فلاش‌بک مکرر، روان‌پزشک.',
        'cognitive-sleep': 'پزشک خانوادگی یا کلینیک خواب برای خواب؛ روان‌پزشک یا روان‌شناس برای بیش‌فعالی، وسواس و الگوهای فکری.',
        'connection-identity': 'مشاور دارای مجوز، درمانگر زوج یا خانواده، یا مشاور سوگ.',
      },
      detailHeading: 'پشتیبانی تخصصی بالینی',
      prepToggle: 'آماده‌سازی برای جلسه مراجعه',
      prepQuestions: [
        'چه چیزی را از چه زمانی متوجه شده‌ام؟',
        'این موضوع چه تاثیری بر خواب، کار و روابطم دارد؟',
        'چه کارهایی را امتحان کرده‌ام و آیا کمک کرد؟',
        'چه دارو یا مکملی مصرف می‌کنم؟',
      ],
      prepCopy: 'کپی قالب یادداشت',
      prepCopied: 'کپی شد. آن را در برنامه یادداشت‌تان بچسبانید.',
      prepCopyFailed: 'مرورگر کپی را مسدود کرد. به‌جای آن، پرسش‌های بالا را انتخاب کنید.',
      prepTitle: (pathway) => `یادداشت‌های جلسه: ${pathway}`,
      disclaimer: 'این برنامه یک وسیله پزشکی نیست و جایگزین مراقبت تخصصی نمی‌شود.',
    },
    social: {
      empty: 'هنوز چیزی اینجا نیست.',
      privacyNote: 'جامعه نمایشی: پست‌ها، پاسخ‌ها و یادداشت‌ها فقط در همین نشست مرورگر می‌مانند و بارگذاری نمی‌شوند. لطفاً اطلاعات شخصی یا شناسایی‌کننده منتشر نکنید.',
      roomsNote: 'اتاق‌های تمرینی: روی همین دستگاه شبیه‌سازی می‌شوند. از میکروفون استفاده نمی‌شود و صدایی ارسال نمی‌شود.',
      friendIncoming: 'می‌خواهد ارتباط بگیرد',
      friendRequestSent: 'درخواست ارسال شد',
      friendCancel: 'لغو درخواست',
      friendAccept: 'پذیرفتن',
      friendDecline: 'رد کردن',
      friendRemove: 'حذف',
      notice: {
        send: (n) => `درخواست دوستی برای ${n} ارسال شد.`,
        cancel: (n) => `درخواست برای ${n} لغو شد.`,
        accept: (n) => `اکنون با ${n} در ارتباط هستید.`,
        decline: (n) => `درخواست ${n} رد شد.`,
        remove: (n) => `${n} از ارتباطات شما حذف شد.`,
      },
      narrationOn: 'قسمت‌ها به‌صورت روایت گفتاری خلاصه هر قسمت با صدای دستگاه شما پخش می‌شوند.',
      narrationOff: 'روایت گفتاری در این مرورگر پشتیبانی نمی‌شود، بنابراین فقط خط زمانی پیشرفت پخش می‌شود.',
    },
  },
};
