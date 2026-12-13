/*
 * Jalali (Solar Hijri) calendar arithmetic.
 *
 * Everything here is derived from one published fact per year: the Gregorian date
 * of 1 Farvardin (Nowruz). Those dates are written out below for the years this
 * product can show, and a year outside the range is refused rather than guessed.
 *
 * The first version of this file mixed two different published algorithms — a day
 * count from 1600 with an absolute Julian day number — and produced wrong dates;
 * the calendar tests caught six of them. This version takes the month lengths, the
 * weekday and both conversions from Nowruz and from the exact Julian day number.
 */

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

/** 1 Farvardin, as its Gregorian date, from published calendars. */
const NOWRUZ: Record<number, GregorianDate> = {
  1399: { year: 2020, month: 3, day: 20 },
  1400: { year: 2021, month: 3, day: 21 },
  1401: { year: 2022, month: 3, day: 21 },
  1402: { year: 2023, month: 3, day: 21 },
  1403: { year: 2024, month: 3, day: 20 },
  1404: { year: 2025, month: 3, day: 21 },
  1405: { year: 2026, month: 3, day: 21 },
  1406: { year: 2027, month: 3, day: 21 },
  1407: { year: 2028, month: 3, day: 20 },
  1408: { year: 2029, month: 3, day: 20 },
  1409: { year: 2030, month: 3, day: 21 },
};

const FIRST_YEAR = 1399;
const LAST_YEAR = 1409;

/** Days since 1 January 4713 BC, proleptic Gregorian. */
export function gregorianDayNumber(gy: number, gm: number, gd: number): number {
  const a = div(14 - gm, 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return gd + div(153 * m + 2, 5) + 365 * y + div(y, 4) - div(y, 100) + div(y, 400) - 32045;
}

/** The Gregorian date of an absolute day number, the exact inverse of the above. */
export function fromDayNumber(dayNumber: number): GregorianDate {
  const a = dayNumber + 32044;
  const b = div(4 * a + 3, 146097);
  const c = a - div(146097 * b, 4);
  const d = div(4 * c + 3, 1461);
  const e = c - div(1461 * d, 4);
  const m = div(5 * e + 2, 153);
  return {
    year: 100 * b + d - 4800 + div(m, 10),
    month: m + 3 - 12 * div(m, 10),
    day: e - div(153 * m + 2, 5) + 1,
  };
}

function nowruzDayNumber(jy: number): number {
  const date = NOWRUZ[jy];
  if (!date) throw new Error(`No Nowruz for ${jy}.`);
  return gregorianDayNumber(date.year, date.month, date.day);
}

/** 0 is Saturday, 1 Sunday, … 6 Friday. */
export function weekdayOfDayNumber(dayNumber: number): number {
  return (mod(dayNumber, 7) + 2) % 7;
}

/**
 * 31 for the first six months, 30 for the next five, and Esfand 30 in a year
 * that runs 366 days to the next Nowruz.
 */
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const span = nowruzDayNumber(jy + 1) - nowruzDayNumber(jy);
  return span === 366 ? 30 : 29;
}

/** Gregorian year, month, day to a Jalali date. */
export function toJalali(gy: number, gm: number, gd: number): JalaliDate {
  const dayNumber = gregorianDayNumber(gy, gm, gd);
  let jy = 0;
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year += 1) {
    if (nowruzDayNumber(year) <= dayNumber) jy = year;
  }
  if (!jy) throw new Error(`That date is before the supported range.`);
  let rest = dayNumber - nowruzDayNumber(jy);
  for (let jm = 1; jm <= 12; jm += 1) {
    const length = jalaliMonthLength(jy, jm);
    if (rest < length) return { year: jy, month: jm, day: rest + 1 };
    rest -= length;
  }
  throw new Error(`No Jalali date for ${gy}/${gm}/${gd}.`);
}

/** Jalali to Gregorian, counted from the same Nowruz. */
export function toGregorian(jy: number, jm: number, jd: number): GregorianDate {
  if (jm < 1 || jm > 12) throw new Error(`Not a Jalali month: ${jy}/${jm}/${jd}.`);
  const length = jalaliMonthLength(jy, jm);
  if (jd < 1 || jd > length) throw new Error(`Not a Jalali day: ${jy}/${jm}/${jd}.`);
  let offset = jd - 1;
  for (let month = 1; month < jm; month += 1) offset += jalaliMonthLength(jy, month);
  return fromDayNumber(nowruzDayNumber(jy) + offset);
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

/* The same two rows for the English interface, so a visitor reading English is
   not handed a month header or a weekday column in another script. */
export const JALALI_MONTHS_EN = [
  'Farvardin',
  'Ordibehesht',
  'Khordad',
  'Tir',
  'Mordad',
  'Shahrivar',
  'Mehr',
  'Aban',
  'Azar',
  'Dey',
  'Bahman',
  'Esfand',
];

export const JALALI_WEEKDAYS_EN = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
];

/** The form a date is stored and shown in: 1404/09/21. */
export function formatJalali(date: JalaliDate): string {
  return `${date.year}/${String(date.month).padStart(2, '0')}/${String(date.day).padStart(2, '0')}`;
}

export function jalaliOf(date: Date): JalaliDate {
  return toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** True for a day before today, compared without needing a conversion. */
export function isPast(date: JalaliDate): boolean {
  const key = (value: JalaliDate): number => value.year * 10_000 + value.month * 100 + value.day;
  return key(date) < key(jalaliOf(new Date()));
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
