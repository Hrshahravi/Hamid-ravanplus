/*
 * Generates a small .ics calendar file on the device from a booking receipt.
 * It carries only the stated appointment facts: therapist, date, time window,
 * mode and the clinic's stated location/online note. No account id, contact
 * detail or medical information is included.
 */
import { toGregorian } from './jalali';

export interface CalendarBooking {
  reference: string;
  therapistNameFa: string;
  mode: 'online' | 'in-person';
  date: string;
  window: string;
  status: 'pending-confirmation' | 'confirmed' | 'cancelled';
}

const WINDOWS: Record<string, [number, number]> = {
  '۹ تا ۱۱': [9, 11],
  '۱۱ تا ۱۳': [11, 13],
  '۱۴ تا ۱۶': [14, 16],
  '۱۶ تا ۱۸': [16, 18],
  '۱۸ تا ۲۰': [18, 20],
  '9–11': [9, 11],
  '11–13': [11, 13],
  '14–16': [14, 16],
  '16–18': [16, 18],
  '18–20': [18, 20],
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

// The booking dates are Jalali in 1399–1409; an out-of-range or unknown date
// falls back to text-only, never to a guessed Gregorian day.
function gregorianOf(value: string): [number, number, number] | null {
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  try {
    const date = toGregorian(Number(match[1]), Number(match[2]), Number(match[3]));
    return [date.year, date.month, date.day];
  } catch {
    return null;
  }
}

const COMPACT_UTC = (now: Date) =>
  `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(
    now.getUTCHours(),
  )}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;

export function buildBookingIcs(booking: CalendarBooking, lang: 'fa' | 'en' = 'fa'): string {
  const fa = lang === 'fa';
  const gregorian = gregorianOf(booking.date);
  const windowHours = WINDOWS[booking.window.trim()];
  const pending = booking.status === 'pending-confirmation';
  const summary = fa
    ? `${pending ? 'درخواست نوبت (در انتظار تأیید)' : 'نوبت'} — ${booking.therapistNameFa}`
    : `${pending ? 'Appointment request (awaiting confirmation)' : 'Appointment'} — ${booking.therapistNameFa}`;
  const location =
    booking.mode === 'online'
      ? fa
        ? 'مشاورهٔ آنلاین (نشانی جلسه از کلینیک اعلام می‌شود)'
        : 'Online consultation (session link from the clinic)'
      : fa
        ? 'کلینیک بینش نوین — حضوری'
        : 'Binesh Novin Clinic — in person';
  const description = [
    fa ? `شمارهٔ پیگیری: ${booking.reference}` : `Reference: ${booking.reference}`,
    fa ? `پنجرهٔ زمانی: ${booking.window}` : `Time window: ${booking.window}`,
    fa ? `نوع جلسه: ${booking.mode === 'online' ? 'آنلاین' : 'حضوری'}` : `Mode: ${booking.mode}`,
    pending
      ? fa
        ? 'این رویداد در انتظار تأیید کلینیک است و قطعی نیست.'
        : 'This event awaits clinic confirmation and is not yet confirmed.'
      : fa
        ? 'این رویداد از رسید نوبت روان‌پلاس ساخته شده است.'
        : 'Generated from a RavanPlus booking receipt.',
  ].join('\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RavanPlus//Booking//FA', 'CALSCALE:GREGORIAN'];
  lines.push('BEGIN:VEVENT');
  lines.push(`UID:${escapeIcs(booking.reference)}@ravanplus.local`);
  lines.push(`DTSTAMP:${COMPACT_UTC(new Date())}`);
  if (gregorian && windowHours) {
    const [gy, gm, gd] = gregorian;
    lines.push(`DTSTART;TZID=Asia/Tehran:${gy}${pad(gm)}${pad(gd)}T${pad(windowHours[0])}0000`);
    lines.push(`DTEND;TZID=Asia/Tehran:${gy}${pad(gm)}${pad(gd)}T${pad(windowHours[1])}0000`);
  } else if (gregorian) {
    const [gy, gm, gd] = gregorian;
    lines.push(`DTSTART;VALUE=DATE:${gy}${pad(gm)}${pad(gd)}`);
  }
  lines.push(`SUMMARY:${escapeIcs(summary)}`);
  lines.push(`LOCATION:${escapeIcs(location)}`);
  lines.push(`DESCRIPTION:${escapeIcs(description)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function bookingIcsFilename(booking: Pick<CalendarBooking, 'reference'>): string {
  return `ravanplus-booking-${booking.reference.replace(/[^A-Za-z0-9-]/g, '')}.ics`;
}
