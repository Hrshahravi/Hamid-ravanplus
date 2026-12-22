/*
 * The booking API's pure protocol: validation, sealing and token comparison.
 *
 * The Worker uses these helpers, so the visitor's name and mobile number are
 * sealed with AES-GCM under CLINIC_CONTACT_KEY before they are stored, and the
 * clinic's token is compared in constant time. No Node-only module is imported:
 * the same code runs in Workers and in the Node tests.
 */
export type BookingMode = 'online' | 'in-person';
export type BookingStatus = 'pending-confirmation' | 'confirmed' | 'cancelled';

export interface BookingPayload {
  therapistId: string;
  therapistNameFa: string;
  mode: BookingMode;
  date: string;
  window: string;
  fullName: string;
  mobile: string;
}

export interface BookingContact {
  fullName: string;
  mobile: string;
}

export interface ClinicBooking {
  reference: string;
  therapistId: string;
  therapistNameFa: string;
  mode: BookingMode;
  date: string;
  window: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

export type BookingValidation =
  | { ok: true; payload: BookingPayload }
  | { ok: false; problem: string };

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    const arabic = ARABIC_DIGITS.indexOf(digit);
    return arabic >= 0 ? String(arabic) : digit;
  });
}

export function normalizeMobile(input: string): string | null {
  const digits = toAsciiDigits(input).replace(/[^\d+]/g, '');
  if (!/^0?9\d{9}$/.test(digits)) return null;
  return digits.startsWith('0') ? digits : `0${digits}`;
}

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
};

/** Same rules and same fixed error sentences as server/booking.ts. */
export function validateBookingPayload(value: unknown): BookingValidation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, problem: 'A request body object is required.' };
  }
  const body = value as Record<string, unknown>;
  const therapistId = clean(body.therapistId, 64);
  const therapistNameFa = clean(body.therapistNameFa, 120);
  const window = clean(body.window, 40);
  const fullName = clean(body.fullName, 120);
  const date = clean(body.date, 10);
  const mobile = typeof body.mobile === 'string' ? normalizeMobile(body.mobile) : null;
  if (!therapistId) return { ok: false, problem: 'A therapist is required.' };
  if (!therapistNameFa) return { ok: false, problem: 'A therapist name is required.' };
  if (body.mode !== 'online' && body.mode !== 'in-person') {
    return { ok: false, problem: 'The consultation mode must be online or in-person.' };
  }
  if (!date || !/^1[34]\d{2}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(toAsciiDigits(date))) {
    return { ok: false, problem: 'The date must be a Jalali date, as 1405/09/22.' };
  }
  if (!window) return { ok: false, problem: 'A preferred time window is required.' };
  if (!fullName || fullName.length < 3) {
    return { ok: false, problem: 'A full name of at least three characters is required.' };
  }
  if (!mobile) return { ok: false, problem: 'A mobile number as 09xxxxxxxxx is required.' };
  return {
    ok: true,
    payload: {
      therapistId,
      therapistNameFa,
      mode: body.mode,
      date: toAsciiDigits(date),
      window,
      fullName,
      mobile,
    },
  };
}

export function publicBooking(row: Record<string, unknown>): ClinicBooking {
  return {
    reference: String(row.reference),
    therapistId: String(row.therapist_id),
    therapistNameFa: String(row.therapist_name_fa),
    mode: row.mode === 'online' ? 'online' : 'in-person',
    date: String(row.date),
    window: String(row.window),
    status:
      row.status === 'confirmed' || row.status === 'cancelled'
        ? row.status
        : 'pending-confirmation',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

/* --------------------------------------------------------------- sealing */

const KEY_BYTES = 32;
const IV_BYTES = 12;

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function contactKeyBytes(value: string | undefined): Uint8Array | null {
  if (!value) return null;
  try {
    const bytes = base64UrlDecode(value.trim());
    return bytes.length === KEY_BYTES ? bytes : null;
  } catch {
    return null;
  }
}

const bytesOf = (bytes: Uint8Array): BufferSource => bytes as unknown as BufferSource;

export async function sealContact(
  key: Uint8Array,
  reference: string,
  contact: BookingContact,
): Promise<string> {
  const imported = await crypto.subtle.importKey(
    'raw',
    bytesOf(key),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = new TextEncoder().encode(JSON.stringify(contact));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: bytesOf(iv),
        additionalData: bytesOf(new TextEncoder().encode(reference)),
      },
      imported,
      bytesOf(data),
    ),
  );
  return `v1.${base64UrlEncode(iv)}.${base64UrlEncode(encrypted)}`;
}

export async function openContact(
  key: Uint8Array,
  reference: string,
  sealed: string,
): Promise<BookingContact | null> {
  const [version, ivPart, dataPart] = sealed.split('.');
  if (version !== 'v1' || !ivPart || !dataPart) return null;
  try {
    const imported = await crypto.subtle.importKey(
      'raw',
      bytesOf(key),
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: bytesOf(base64UrlDecode(ivPart)),
        additionalData: bytesOf(new TextEncoder().encode(reference)),
      },
      imported,
      bytesOf(base64UrlDecode(dataPart)),
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as {
      fullName?: unknown;
      mobile?: unknown;
    };
    return typeof parsed.fullName === 'string' && typeof parsed.mobile === 'string'
      ? { fullName: parsed.fullName, mobile: parsed.mobile }
      : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- clinic token */

/** Compare two secrets without leaking their length or where they differ. */
export async function tokenMatches(provided: string, expected: string): Promise<boolean> {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let different = 0;
  for (let index = 0; index < left.length; index += 1) different |= left[index] ^ right[index];
  return different === 0;
}
