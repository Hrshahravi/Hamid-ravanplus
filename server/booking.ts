/*
 * The clinic's booking service.
 *
 * It is prepared, tested and ready to deploy — and it is NOT running. This
 * repository is published as a static site on GitHub Pages, and no clinic host,
 * token or encryption key exists yet. `server/README.md` says exactly what is
 * missing and how to start it.
 *
 * Decisions worth knowing before changing this file:
 *
 * - A request stays a request. It is stored as `pending-confirmation` and never
 *   becomes an appointment on its own; only the clinic moves it.
 * - The visitor's name and mobile number are sealed with AES-GCM under a key that
 *   exists only in the server environment, and the list an administrator reads
 *   never contains either of them. They are opened one request at a time.
 * - Every write is validated and rate limited before it reaches the store.
 * - No patient detail is ever written to a log by this module.
 */
import { Buffer } from 'node:buffer';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';

export type ConsultationMode = 'online' | 'in-person';
export type RequestStatus = 'pending-confirmation' | 'confirmed' | 'cancelled';

/** What the visitor's own browser sends. */
export interface BookingPayload {
  therapistId: string;
  therapistNameFa: string;
  mode: ConsultationMode;
  /** Jalali date as 1405/09/22. */
  date: string;
  /** The preferred window, as the clinic's staff read it. */
  window: string;
  fullName: string;
  mobile: string;
}

/** What the clinic reads: never a name and never a phone number. */
export interface ClinicRequest {
  reference: string;
  therapistId: string;
  therapistNameFa: string;
  mode: ConsultationMode;
  date: string;
  window: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

interface StoredRecord extends ClinicRequest {
  /** Sealed contact details: v1.iv.cipher, base64url. */
  contact: string;
}

export type Validation =
  | { ok: true; payload: BookingPayload }
  | { ok: false; problem: string };

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** A number a Persian keyboard types, as an ASCII digit. */
export function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    const arabic = ARABIC_DIGITS.indexOf(digit);
    return arabic >= 0 ? String(arabic) : digit;
  });
}

/** 09xxxxxxxxx, 9xxxxxxxxx or a spaced/parenthesised version of it. */
export function normalizeMobile(input: string): string | null {
  const digits = toAsciiDigits(input).replace(/[^\d+]/g, '');
  if (!/^0?9\d{9}$/.test(digits)) return null;
  return digits.startsWith('0') ? digits : `0${digits}`;
}

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
};

/**
 * Validates one request as it arrives.
 *
 * Every message is a fixed sentence: a validation error must never echo the
 * value that failed, because that value is the visitor's own data.
 */
export function validateBooking(value: unknown): Validation {
  if (!value || typeof value !== 'object') {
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
  if (!mobile) {
    return { ok: false, problem: 'A mobile number as 09xxxxxxxxx is required.' };
  }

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

/* ------------------------------------------------------------------ sealing */

const KEY_BYTES = 32;
const IV_BYTES = 12;

/** The key the server keeps: CLINIC_CONTACT_KEY, as 32 bytes in base64. */
export function readContactKey(value: string | undefined): Buffer | null {
  if (!value) return null;
  const key = Buffer.from(value, 'base64');
  return key.length === KEY_BYTES ? key : null;
}

/**
 * Seals one contact block, bound to its reference.
 *
 * The reference is authenticated data, so a sealed blob cannot be moved from one
 * request to another: opening it under the wrong reference fails instead of
 * returning somebody else's name.
 */
export function sealContact(key: Buffer, reference: string, contact: {
  fullName: string;
  mobile: string;
}): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(reference, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(contact), 'utf8')),
    cipher.final(),
  ]);
  return [
    'v1',
    iv.toString('base64url'),
    encrypted.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
  ].join('.');
}

export function openContact(
  key: Buffer,
  reference: string,
  sealed: string,
): { fullName: string; mobile: string } {
  const [version, ivPart, dataPart, tagPart] = sealed.split('.');
  if (version !== 'v1' || !ivPart || !dataPart || !tagPart) {
    throw new Error('The sealed contact is not readable.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivPart, 'base64url'));
  decipher.setAAD(Buffer.from(reference, 'utf8'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataPart, 'base64url')),
    decipher.final(),
  ]);
  const parsed = JSON.parse(plain.toString('utf8')) as { fullName?: string; mobile?: string };
  if (typeof parsed.fullName !== 'string' || typeof parsed.mobile !== 'string') {
    throw new Error('The sealed contact is not readable.');
  }
  return { fullName: parsed.fullName, mobile: parsed.mobile };
}

/* -------------------------------------------------------------------- store */

export interface StoreOptions {
  key: Buffer;
  now?: () => Date;
  newReference?: () => string;
}

export interface BookingStore {
  create(payload: BookingPayload): ClinicRequest;
  list(): ClinicRequest[];
  updateStatus(reference: string, status: RequestStatus): ClinicRequest | null;
  openContact(reference: string): { fullName: string; mobile: string } | null;
  read(reference: string): ClinicRequest | null;
}

const publicOf = (record: StoredRecord): ClinicRequest => {
  const { contact, ...rest } = record;
  void contact;
  return { ...rest };
};

/**
 * An in-memory store, deliberately.
 *
 * A real clinic database is a decision the clinic has to make (which provider,
 * which region, which retention rule). The interface here is what that database
 * has to satisfy, and the tests run against it unchanged.
 */
export function createBookingStore(options: StoreOptions): BookingStore {
  const now = options.now ?? (() => new Date());
  const newReference =
    options.newReference ?? (() => `RP-${now().getFullYear()}-${randomInt(1000, 10_000)}`);
  const records = new Map<string, StoredRecord>();

  return {
    create(payload) {
      let reference = newReference();
      for (let attempt = 0; records.has(reference) && attempt < 8; attempt += 1) {
        reference = newReference();
      }
      if (records.has(reference)) throw new Error('A unique reference could not be made.');
      const stamp = now().toISOString();
      const record: StoredRecord = {
        reference,
        therapistId: payload.therapistId,
        therapistNameFa: payload.therapistNameFa,
        mode: payload.mode,
        date: payload.date,
        window: payload.window,
        status: 'pending-confirmation',
        createdAt: stamp,
        updatedAt: stamp,
        contact: sealContact(options.key, reference, {
          fullName: payload.fullName,
          mobile: payload.mobile,
        }),
      };
      records.set(reference, record);
      return publicOf(record);
    },

    list() {
      return Array.from(records.values())
        .map(publicOf)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
    },

    read(reference: string) {
      const record = records.get(reference);
      return record ? publicOf(record) : null;
    },

    updateStatus(reference, status) {
      const record = records.get(reference);
      if (!record) return null;
      record.status = status;
      record.updatedAt = now().toISOString();
      return publicOf(record);
    },

    openContact(reference) {
      const record = records.get(reference);
      if (!record) return null;
      return openContact(options.key, reference, record.contact);
    },
  };
}

/* ------------------------------------------------------------- rate limiting */

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
}

export interface RateLimiter {
  allow(key: string): boolean;
}

/** A sliding window of allowed attempts per client, so one address cannot flood. */
export function createRateLimiter(options: RateLimitOptions): RateLimiter {
  const now = options.now ?? (() => Date.now());
  const hits = new Map<string, number[]>();
  return {
    allow(key) {
      const stamp = now();
      const recent = (hits.get(key) ?? []).filter((time) => stamp - time < options.windowMs);
      if (recent.length >= options.limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(stamp);
      hits.set(key, recent);
      return true;
    },
  };
}

/* ------------------------------------------------------------------- tokens */

/** A constant-time comparison, so a token cannot be found by timing it. */
export function tokenMatches(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
