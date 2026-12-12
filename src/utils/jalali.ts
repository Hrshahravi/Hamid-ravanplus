/*
 * Jalali (Solar Hijri) calendar arithmetic.
 *
 * The Persian calendar the booking form needs: a Gregorian date to Jalali, the days
 * of a Jalali month, and the weekday of a day so the month grid can start under
 * the right column. The forward conversion is the standard arithmetic one. The
 * inverse is a binary search over the Gregorian day number that checks its own
 * answer, so it cannot return a silently wrong date, and the weekday comes from
 * an absolute day count rather than from a second conversion.
 */

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394,
  2456, 3178,
];

export interface JalaliDate {
  year: number;
  month: number;
  day: number;
}

export interface GregorianDate {
  year: number;
  month: number;
  day: number;
}

const div = (a: number, b: number): number => Math.floor(a / b);
const mod = (a: number, b: number): number => a - Math.floor(a / b) * b;

/** Days since 1 January 4713 BC, proleptic Gregorian. */
export function gregorianDayNumber(gy: number, gm: number, gd: number): number {
  const a = div(14 - gm, 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return gd + div(153 * m + 2, 5) + 365 * y + div(y, 4) - div(y, 100) + div(y, 400) - 32045;
}

/** The Gregorian date of an absolute day number, through a fixed UTC anchor. */
export function fromDayNumber(dayNumber: number): GregorianDate {
  const anchor = Date.UTC(2000, 0, 1);
  const anchorDay = gregorianDayNumber(2000, 1, 1);
  const date = new Date(anchor + (dayNumber - anchorDay) * 86_400_000);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/**
 * 0 is Saturday, 1 Sunday, … 6 Friday.
 *
 * An absolute day count is what decides it: Monday 1 January 2024 is day 2460311,
 * which is 0 modulo 7, and Monday is the third day of a Saturday-first week, so
 * the count is shifted by two. This is arithmetic, not a locale lookup.
 */
export function weekdayOfDayNumber(dayNumber: number): number {
  return (mod(dayNumber, 7) + 2) % 7;
}

function leapJalali(jy: number): boolean {
  let previous = BREAKS[0];
  let leap = -14;
  let index = 1;
  while (index < BREAKS.length && jy >= BREAKS[index]) {
    const current = BREAKS[index];
    leap = leap + div(current - previous, 33) * 8 + div(mod(current - previous, 33), 4);
    previous = current;
    index += 1;
  }
  return mod(mod(leap + div(jy - previous, 33) * 8 + div(mod(jy - previous, 33) + 3, 4), 33), 4) === 1;
}

/** 31 for the first six months, 30 for the next five, 29 or 30 for Esfand. */
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return leapJalali(jy) ? 30 : 29;
}

/** Gregorian year, month, day to a Jalali date. */
export function toJalali(gy: number, gm: number, gd: number): JalaliDate {
  const jDayNo = gregorianDayNumber(gy, gm, gd) - 79;
  const jNp = div(jDayNo, 12053);
  let rest = mod(jDayNo, 12053);
  let jy = 979 + 33 * jNp + 4 * div(rest, 1461);
  rest = mod(rest, 1461);
  if (rest >= 366) {
    jy += div(rest - 1, 365);
    rest = mod(rest - 1, 365);
  }
  let jm = 0;
  let jd = 0;
  for (let index = 0; index < 11; index += 1) {
    const monthDays = jalaliMonthLength(jy, index + 1);
    if (rest < monthDays) {
      jm = index + 1;
      jd = rest + 1;
      break;
    }
    rest -= monthDays;
  }
  if (jm === 0) {
    jm = 12;
    jd = rest + 1;
  }
  return { year: jy, month: jm, day: jd };
}

const dateKey = (date: JalaliDate): number => date.year * 10_000 + date.month * 100 + date.day;

/**
 * Jalali to Gregorian by binary search on the day number, each step checked by
 * converting the candidate back. It throws rather than returning a wrong day.
 */
export function toGregorian(jy: number, jm: number, jd: number): GregorianDate {
  if (jm < 1 || jm > 12 || jd < 1 || jd > jalaliMonthLength(jy, jm)) {
    throw new Error(`Not a Jalali date: ${jy}/${jm}/${jd}.`);
  }
  const wanted = dateKey({ year: jy, month: jm, day: jd });
  let low = gregorianDayNumber(1800, 1, 1);
  let high = gregorianDayNumber(2200, 1, 1);
  while (low <= high) {
    const mid = div(low + high, 2);
    const gregorian = fromDayNumber(mid);
    const candidate = dateKey(toJalali(gregorian.year, gregorian.month, gregorian.day));
    if (candidate === wanted) return gregorian;
    if (candidate < wanted) low = mid + 1;
    else high = mid - 1;
  }
  throw new Error(`No Gregorian day for ${jy}/${jm}/${jd}.`);
}

/** The absolute day number of a Jalali date. */
export function jalaliDayNumber(jy: number, jm: number, jd: number): number {
  const gregorian = toGregorian(jy, jm, jd);
  return gregorianDayNumber(gregorian.year, gregorian.month, gregorian.day);
}

/** 0 is Saturday, for the column the day belongs under. */
export function jalaliWeekday(jy: number, jm: number, jd: number): number {
  return weekdayOfDayNumber(jalaliDayNumber(jy, jm, jd));
}

export const JALALI_MONTHS_FA = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

/** Saturday first, as a Persian calendar is printed. */
export const JALALI_WEEKDAYS_FA = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

/** The form a date is stored and shown in: 1404/09/21. */
export function formatJalali(date: JalaliDate): string {
  return `${date.year}/${String(date.month).padStart(2, '0')}/${String(date.day).padStart(2, '0')}`;
}

export function jalaliOf(date: Date): JalaliDate {
  return toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * True for a day before today.
 *
 * It compares the two Jalali dates directly, so it needs no conversion and cannot
 * be wrong about a leap month.
 */
export function isPast(date: JalaliDate): boolean {
  return dateKey(date) < dateKey(jalaliOf(new Date()));
}

/** The next `count` days from today, in Jalali. */
export function nextDays(count: number): JalaliDate[] {
  const days: JalaliDate[] = [];
  const now = new Date();
  for (let index = 0; index < count; index += 1) {
    days.push(jalaliOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + index)));
  }
  return days;
}
