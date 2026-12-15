/*
 * Persian-first formatting for the Hamdeli Network (شبکه همدلی).
 *
 * MINDVERSE opens in Persian (fa-IR), right to left. Everything a visitor
 * reads uses Persian numerals and Persian labels; brand names, handles, URLs,
 * licence codes and hotline numbers stay in Latin script on purpose.
 */

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** The Latin digits of a number or text, written with Persian numerals. */
export function faNum(value: number | string): string {
  return String(value).replace(/[0-9]/g, (digit) => FA_DIGITS[Number(digit)] ?? digit);
}

/** A count (members, unread, results) in Persian numerals. */
export function faCount(value: number): string {
  return faNum(value);
}

/** A percentage, as «۴۸٪». */
export function faPct(value: number): string {
  return `${faNum(Math.round(value))}٪`;
}

/** A clock length in seconds, as «۰۰:۰۵». */
export function faClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${faNum(String(mins).padStart(2, '0'))}:${faNum(String(secs).padStart(2, '0'))}`;
}

/** The age tier a visitor sees, in Persian. */
export function faAgeTier(tier: string): string {
  switch (tier) {
    case 'child_supervised':
      return 'کودک با همراهی سرپرست';
    case 'teen_13_15':
      return 'نوجوان ۱۳ تا ۱۵';
    case 'teen_16_17':
      return 'نوجوان ۱۶ تا ۱۷';
    case 'adult_18_plus':
      return 'بزرگسال ۱۸+';
    default:
      return tier.replace(/_/g, ' ');
  }
}

/** The platform role a visitor sees, in Persian. */
export function faPlatformRole(role: string): string {
  switch (role) {
    case 'expert':
      return 'متخصص';
    case 'moderator':
      return 'ناظر';
    case 'admin':
      return 'مدیر';
    default:
      return 'عضو';
  }
}

/** The club role a visitor sees, in Persian. */
export function faClubRole(role: string): string {
  switch (role) {
    case 'owner':
      return 'بلندپایه';
    case 'admin':
      return 'مدیر';
    case 'moderator':
      return 'ناظر';
    case 'expert':
      return 'متخصص';
    case 'member':
      return 'عضو';
    default:
      return 'مهمان';
  }
}

/** The companion mode a visitor sees, in Persian. */
export function faCompanionMode(mode: string): string {
  switch (mode) {
    case 'learning':
      return 'یادگیری';
    case 'psychology':
      return 'روان‌شناسی';
    case 'meditation':
      return 'مراقبه';
    case 'parenting':
      return 'فرزندپروری';
    case 'discovery':
      return 'کشف هم‌مسیر';
    case 'content':
      return 'بازتاب محتوا';
    case 'search':
      return 'جست‌وجوی دانش';
    default:
      return mode;
  }
}

/** The visibility a profile or club has, in Persian. */
export function faVisibility(visibility: string): string {
  switch (visibility) {
    case 'public':
      return 'عمومی';
    case 'followers':
      return 'دنبالکنندگان';
    case 'friends':
      return 'دوستان';
    case 'draft':
      return 'پیشنویس';
    case 'private':
      return 'خصوصی';
    case 'restricted':
      return 'محدود به سن';
    default:
      return visibility;
  }
}


/** A verified expert's specialty, in Persian. */
export function faSpecialty(specialty: string): string {
  switch (specialty) {
    case 'Psychologist':
      return 'روان‌شناس';
    case 'Psychiatrist':
      return 'روان‌پزشک';
    case 'Child Specialist':
      return 'متخصص کودک';
    case 'Family Specialist':
      return 'متخصص خانواده';
    default:
      return specialty;
  }
}

/** A community event category (typed in the data as English), in Persian. */
export function faEventCategory(category: string): string {
  switch (category) {
    case 'Workshop':
      return 'کارگاه';
    case 'Webinar':
      return 'وبینار';
    case 'Book Club':
      return 'باشگاه کتاب‌خوانی';
    case 'Group Meditation':
      return 'مراقبهٔ گروهی';
    case 'Parenting Circle':
      return 'حلقهٔ فرزندپروری';
    default:
      return category;
  }
}
