import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PROFILE_LIMITS,
  clearSessionCookie,
  clearTherapistCookie,
  cookieValue,
  hashCode,
  isSessionToken,
  newAnonymousId,
  randomToken,
  sanitizeProfile,
  sessionCookie,
  therapistCookie,
} from './anonymous.ts';

test('an anonymous token is unpredictable and only its hash is kept', async () => {
  const first = randomToken();
  const second = randomToken();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
  assert.equal(isSessionToken(first), true);
  assert.equal(isSessionToken('not-a-token'), false);
  assert.equal(isSessionToken(null), false);

  const hash = await hashCode(first);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, first);
  assert.equal(await hashCode(first), hash);
  assert.notEqual(await hashCode(second), hash);
});

test('the session cookie is HttpOnly, Secure and cross-site for the Worker', () => {
  const cookie = sessionCookie('a'.repeat(64), 30 * 24 * 3600);
  assert.match(cookie, /^rp_session=a{64};/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=None/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=2592000/);
  assert.match(clearSessionCookie(), /Max-Age=0/);
});

test('the therapist cookie travels with the cross-site clinic fetch too', () => {
  const cookie = therapistCookie('a'.repeat(64), 7 * 24 * 3600);
  assert.match(cookie, /^rp_therapist=a{64};/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=None/);
  assert.match(clearTherapistCookie(), /SameSite=None/);
  assert.match(clearTherapistCookie(), /Max-Age=0/);
});

test('one cookie is read out of many, and a missing one is null', () => {
  assert.equal(cookieValue('a=1; rp_session=abc; b=2', 'rp_session'), 'abc');
  assert.equal(cookieValue('rp_session=' + 'b'.repeat(64), 'rp_session'), 'b'.repeat(64));
  assert.equal(cookieValue('a=1; b=2', 'rp_session'), null);
  assert.equal(cookieValue(null, 'rp_session'), null);
  assert.equal(cookieValue('rp_session=', 'rp_session'), null);
});

test('an anonymous id is opaque and never built from the visitor', () => {
  const first = newAnonymousId();
  const second = newAnonymousId();
  assert.match(first, /^anon_[a-f0-9-]+$/);
  assert.notEqual(first, second);
});

test('only the optional profile fields that were sent are accepted', () => {
  const patch = sanitizeProfile({ nickname: '  مهتاب  ', goals: 'خواب بهتر', extra: 'ignored' });
  assert.equal(patch.ok, true);
  assert.deepEqual(patch.fields, { nickname: 'مهتاب', goals: 'خواب بهتر' });
  assert.equal('extra' in patch.fields, false);
  assert.deepEqual(sanitizeProfile({ gender: '' }).fields, { gender: '' });
  assert.deepEqual(sanitizeProfile({}).fields, {});
  assert.equal(sanitizeProfile(null).ok, false);
  assert.equal(sanitizeProfile([]).ok, false);
  assert.equal(sanitizeProfile({ nickname: 42 }).ok, false);
  assert.equal(sanitizeProfile({ nickname: 'x'.repeat(PROFILE_LIMITS.nickname + 1) }).ok, false);
});
