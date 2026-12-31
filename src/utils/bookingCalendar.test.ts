import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingIcsFilename, buildBookingIcs } from './bookingCalendar.ts';

const booking = {
  reference: 'RP-2026-1234',
  therapistNameFa: 'منیره حاتمی',
  mode: 'in-person' as const,
  date: '1405/09/22',
  window: '۹ تا ۱۱',
  status: 'pending-confirmation' as const,
};

test('a booking receipt becomes a calendar event with its stated facts only', () => {
  const ics = buildBookingIcs(booking, 'fa');
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /UID:RP-2026-1234@ravanplus\.local/);
  assert.ok(ics.includes('SUMMARY:درخواست نوبت (در انتظار تأیید) — منیره حاتمی'));
  assert.ok(ics.includes('TZID=Asia/Tehran'));
  assert.ok(ics.includes('LOCATION:کلینیک بینش نوین — حضوری'));
  assert.ok(ics.includes('پنجرهٔ زمانی: ۹ تا ۱۱'));
  assert.ok(ics.includes('در انتظار تأیید کلینیک'));
  assert.equal(ics.includes('0912'), false);
  assert.equal(bookingIcsFilename(booking), 'ravanplus-booking-RP-2026-1234.ics');
});

test('a confirmed online event is labelled confirmed and online', () => {
  const ics = buildBookingIcs({ ...booking, status: 'confirmed', mode: 'online' }, 'en');
  assert.ok(ics.includes('SUMMARY:Appointment — منیره حاتمی'));
  assert.ok(ics.includes('LOCATION:Online consultation'));
  assert.equal(ics.includes('awaits clinic confirmation'), false);
});

test('an unknown date or window still produces a valid event instead of a wrong time', () => {
  const ics = buildBookingIcs({ ...booking, date: '1500/01/01', window: 'نامعلوم' }, 'fa');
  assert.match(ics, /BEGIN:VEVENT/);
  assert.equal(ics.includes('DTSTART'), false);
  assert.ok(ics.includes('پنجرهٔ زمانی: نامعلوم'));
});
