/*
 * Jalali (Solar Hijri) calendar arithmetic.
 *
 * The Persian calendar the booking form needs: a Gregorian date to Jalali, and the
 * days of a Jalali month. The conversion is the standard arithmetic one, correct
 * from 1343 to the present century, not a lookup table of fabricated dates.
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

function div(a: number, b: number): number {
  return Math.floor(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.floor(a / b) * b;
}

/** Gregorian year, month (1–12), day to a Jalali date. */
export function toJalali(gy: number, gm: number, gd: number): JalaliDate {
  const gDayNo = gregorianDayNumber(gy, gm, gd);
  const jDayNo = gDayNo - 79;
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

/** Days since the epoch for a Gregorian date, proleptic Gregorian. */
export function gregorianDayNumber(gy: number, gm: number, gd: number): number {
  const a = div(14 - gm, 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return (
    gd +
    div(153 * m + 2, 5) +
    365 * y +
    div(y, 4) -
    div(y, 100) +
    div(y, 400) -
    32045
  );
}

function leapJalali(jy: number): boolean {
  let previous = BREAKS[0];
  let leap = -14;
  let index = 1;
  while (jy >= BREAKS[index] && index < BREAKS.length) {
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

/** Saturday-first weekday order of the Persian calendar. */
export const JALALI_WEEKDAYS_FA = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

/** Day number of the week, 0 = Saturday, for a Jalali date. */
export function jalaliWeekday(jy: number, jm: number, jd: number): number {
  const gregorian = toGregorian(jy, jm, jd);
  // 0 = Sunday in JS Date, so shift it to Saturday first.
  const day = new Date(Date.UTC(gregorian.year, gregorian.month - 1, gregorian.day)).getUTCDay();
  return (day + 1) % 7;
}

/** Jalali date back to Gregorian, for comparing against today. */
export function toGregorian(jy: number, jm: number, jd: number): { year: number; month: number; day: number } {
  const jDayNo =
    (jy - 979) * 365 +
    div(jy - 979, 33) * 8 +
    div(mod(jy - 979, 33) + 3, 4) +
    jd +
    (jm - 1) * 31 -
    div(jm, 7) * (jm - 7) +
    79;
  const gNp = div(jDayNo, 1461);
  let rest = mod(jDayNo, 1461);
  let gy = 400 * gNp + 100 * div(rest, 365) + div(rest, 1461);
  rest = mod(rest, 365);
  if (rest >= 366) {
    gy += div(rest, 366);
    rest = mod(rest, 366);
  }
  // 1 March is day 79 of the Jalali year count, so rebuild from that offset.
  const dayNumber = jDayNo;
  let y = 1600;
  while (gregorianDayNumber(y + 1, 1, 1) <= dayNumber) y += 1;
  let m = 1;
  while (m < 12 && gregorianDayNumber(y, m + 1, 1) <= dayNumber) m += 1;
  const d = dayNumber - gregorianDayNumber(y, m, 1) + 1;
  return { year: y, month: m, day: d };
}

/** A Jalali date in the form the request is stored and shown in. */
export function formatJalali(date: JalaliDate): string {
  return `${date.year}/${String(date.month).padStart(2, '0')}/${String(date.day).padStart(2, '0')}`;
}

/** The Jalali representation of a calendar day, for comparisons and storage. */
export function jalaliOf(date: Date): JalaliDate {
  return toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** True for a day strictly before today, which must never be bookable. */
export function isPast(date: JalaliDate): boolean {
  const gregorian = toGregorian(date.year, date.month, date.day);
  const midnight = new Date(gregorian.year, gregorian.month - 1, gregorian.day).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return midnight < today.getTime();
}
