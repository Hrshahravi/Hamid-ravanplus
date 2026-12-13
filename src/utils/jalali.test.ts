import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatJalali,
  isPast,
  JALALI_MONTHS_EN,
  JALALI_MONTHS_FA,
  JALALI_WEEKDAYS_EN,
  JALALI_WEEKDAYS_FA,
  jalaliMonthLength,
  jalaliWeekday,
  toGregorian,
  toJalali,
} from './jalali';

/*
 * The Jalali calendar, checked against dates from outside this implementation:
 * the Nowruz anchors (1 Farvardin 1403 on 20 March 2024, 1 Farvardin 1404 on
 * 21 March 2025), a leap Esfand, and the weekday of each. A function that only
 * agreed with itself would pass a round-trip and still be wrong, so each anchor is
 * an independent fact.
 */

test('the Gregorian to Jalali anchors match the known Nowruz dates', () => {
  assert.deepEqual(toJalali(2024, 3, 20), { year: 1403, month: 1, day: 1 });
  assert.deepEqual(toJalali(2025, 3, 21), { year: 1404, month: 1, day: 1 });
  assert.deepEqual(toJalali(2024, 3, 19), { year: 1402, month: 12, day: 29 });
});

test('the Jalali to Gregorian direction returns the same anchors', () => {
  assert.deepEqual(toGregorian(1403, 1, 1), { year: 2024, month: 3, day: 20 });
  assert.deepEqual(toGregorian(1404, 1, 1), { year: 2025, month: 3, day: 21 });
});

test('1403 is a leap year, so its Esfand has thirty days', () => {
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.deepEqual(toGregorian(1403, 12, 30), { year: 2025, month: 3, day: 20 });
  assert.equal(jalaliMonthLength(1404, 12), 29);
  assert.equal(jalaliMonthLength(1404, 1), 31);
  assert.equal(jalaliMonthLength(1404, 7), 30);
});

test('a round trip over three years of days gives back the same date', () => {
  let checked = 0;
  for (let dayNumber = 0; dayNumber < 1100; dayNumber += 1) {
    const date = new Date(Date.UTC(2024, 0, 1) + dayNumber * 86_400_000);
    const gregorian = {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
    const jalali = toJalali(gregorian.year, gregorian.month, gregorian.day);
    assert.deepEqual(toGregorian(jalali.year, jalali.month, jalali.day), gregorian);
    checked += 1;
  }
  assert.equal(checked, 1100);
});

test('the weekday is Saturday first, as a Persian month is printed', () => {
  // 1 Farvardin 1403 is Wednesday the twentieth of March 2024, index 4.
  assert.equal(jalaliWeekday(1403, 1, 1), 4);
  // 20 March 2024 was a Wednesday; a Saturday is index 0.
  assert.equal(jalaliWeekday(1403, 1, 4), 0);
  assert.equal(jalaliWeekday(1403, 1, 5), 1);
});

test('the stored form of a date is fixed width', () => {
  assert.equal(formatJalali({ year: 1404, month: 9, day: 21 }), '1404/09/21');
  assert.equal(formatJalali(toJalali(2024, 3, 20)), '1403/01/01');
});

test('a past day is past and a future day is not', () => {
  assert.equal(isPast({ year: 1400, month: 1, day: 1 }), true);
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  assert.equal(isPast(toJalali(nextYear.getFullYear(), nextYear.getMonth() + 1, nextYear.getDate())), false);
});

test('an impossible Jalali date is refused rather than shifted', () => {
  assert.throws(() => toGregorian(1404, 12, 30));
  assert.throws(() => toGregorian(1404, 13, 1));
});

test('both languages name the same twelve months and seven days', () => {
  assert.equal(JALALI_MONTHS_FA.length, 12);
  assert.equal(JALALI_MONTHS_EN.length, 12);
  assert.equal(JALALI_WEEKDAYS_FA.length, 7);
  assert.equal(JALALI_WEEKDAYS_EN.length, 7);
  // The ninth month of the published calendar is Azar, and the first day is a Saturday.
  assert.equal(JALALI_MONTHS_FA[8], 'آذر');
  assert.equal(JALALI_MONTHS_EN[8], 'Azar');
  assert.equal(JALALI_WEEKDAYS_EN[jalaliWeekday(1403, 1, 4)], 'Saturday');
  assert.equal(JALALI_WEEKDAYS_FA[jalaliWeekday(1403, 1, 1)], 'چهارشنبه');
});
