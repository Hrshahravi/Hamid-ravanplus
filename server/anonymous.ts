/*
 * Anonymous-first identity helpers.
 *
 * The visitor starts with no account: the Worker makes an opaque id and an
 * opaque session token, keeps only the token's SHA-256 in the database and the
 * token in an HttpOnly, Secure cookie. Nothing here derives an identity from an
 * IP address, a browser fingerprint or a device characteristic, and nothing is
 * stored in localStorage.
 */

export const SESSION_COOKIE = 'rp_session';
export const THERAPIST_COOKIE = 'rp_therapist';
export const OAUTH_STATE_COOKIE = 'rp_oauth_state';
export const SESSION_DAYS = 30;
export const RENEW_BELOW_DAYS = 7;
export const MAX_TOKEN_LENGTH = 200;

/** A fresh token: 32 random bytes as 64 hex characters. */
export function randomToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Only the hash of a token is kept, so a database copy cannot be used to log in. */
export async function hashCode(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.split('=');
    if (key.trim() === name) {
      const raw = rest.join('=').trim();
      if (!raw || raw.length > MAX_TOKEN_LENGTH) return null;
      return raw;
    }
  }
  return null;
}

/** The session cookie: not readable by page scripts and sent only over https. */
export function sessionCookie(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${maxAgeSeconds}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`;
}

export function therapistCookie(token: string, maxAgeSeconds: number): string {
  // The clinic site is on github.io and the Worker on workers.dev, so this
  // cookie is sent with the cross-site fetch to /therapist/cases as well.
  return `${THERAPIST_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${maxAgeSeconds}`;
}

export function clearTherapistCookie(): string {
  return `${THERAPIST_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`;
}

export function isSessionToken(value: string | null): value is string {
  return Boolean(value && /^[a-f0-9]{64}$/.test(value));
}

/**
 * The optional profile fields and their limits. Every field is optional; a
 * value that is too long or not text is refused, and an unknown field is
 * ignored rather than stored.
 */
export const PROFILE_LIMITS = {
  nickname: 60,
  age_range: 20,
  gender: 30,
  marital_status: 40,
  education: 80,
  occupation: 100,
  family: 300,
  reason: 500,
  goals: 500,
  previous_treatment: 500,
  medication: 500,
  communication: 100,
} as const;

export type ProfileField = keyof typeof PROFILE_LIMITS;

export interface ProfilePatch {
  ok: boolean;
  /** Only the fields sent and accepted; an empty string clears a field. */
  fields: Partial<Record<ProfileField, string>>;
  problem?: string;
}

export function sanitizeProfile(input: unknown): ProfilePatch {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, fields: {}, problem: 'A small JSON object of optional fields is required.' };
  }
  const record = input as Record<string, unknown>;
  const fields: Partial<Record<ProfileField, string>> = {};
  for (const key of Object.keys(PROFILE_LIMITS) as ProfileField[]) {
    if (!(key in record) || record[key] === undefined) continue;
    const value = record[key];
    if (value === null || value === '') {
      fields[key] = '';
      continue;
    }
    if (typeof value !== 'string') {
      return { ok: false, fields: {}, problem: `${key} must be text.` };
    }
    const trimmed = value.trim();
    if (trimmed.length > PROFILE_LIMITS[key]) {
      return { ok: false, fields: {}, problem: `${key} is longer than ${PROFILE_LIMITS[key]} characters.` };
    }
    fields[key] = trimmed;
  }
  return { ok: true, fields };
}

/** An anonymous id: opaque, unpredictable, and not derived from the visitor. */
export function newAnonymousId(): string {
  return `anon_${crypto.randomUUID()}`;
}
