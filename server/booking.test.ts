import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import {
  createBookingStore,
  createRateLimiter,
  normalizeMobile,
  openContact,
  readContactKey,
  sealContact,
  toAsciiDigits,
  tokenMatches,
  validateBooking,
} from './booking';

/*
 * The clinic's booking service, tested without a network.
 *
 * These are the rules a real clinic deployment depends on: a request is a request,
 * the name and phone number are never in the list an administrator reads, one
 * address cannot flood the service, and a sealed contact cannot be moved to
 * another request.
 */

const KEY = readContactKey(Buffer.alloc(32, 7).toString('base64'));
assert.ok(KEY, 'a 32-byte key must be readable');

const payload = {
  therapistId: 'hatami',
  therapistNameFa: 'منیره حاتمی',
  mode: 'in-person' as const,
  date: '1405/09/22',
  window: '۹ تا ۱۱',
  fullName: 'سارا آزمون',
  mobile: '09121234567',
};

const store = (nowIso = '2026-12-13T10:00:00.000Z') =>
  createBookingStore({
    key: KEY,
    now: () => new Date(nowIso),
    newReference: (() => {
      let counter = 1000;
      return () => {
        counter += 1;
        return `RP-2026-${counter}`;
      };
    })(),
  });

test('a mobile number is accepted in the forms a Persian keyboard writes', () => {
  assert.equal(normalizeMobile('0912 345 6789'), '09123456789');
  assert.equal(normalizeMobile('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
  assert.equal(normalizeMobile('9123456789'), '09123456789');
  assert.equal(normalizeMobile('0812345678'), null);
  assert.equal(normalizeMobile('091234567'), null);
  assert.equal(toAsciiDigits('۱۴۰۵/۰۹/۲۲'), '1405/09/22');
});

test('a request is validated before it is stored', () => {
  assert.equal(validateBooking(null).ok, false);
  assert.equal(validateBooking({ ...payload, mode: 'telephone' }).ok, false);
  assert.equal(validateBooking({ ...payload, date: '1405/13/01' }).ok, false);
  assert.equal(validateBooking({ ...payload, date: '22/09/1405' }).ok, false);
  assert.equal(validateBooking({ ...payload, fullName: ' س ' }).ok, false);
  assert.equal(validateBooking({ ...payload, mobile: '12345' }).ok, false);

  const checked = validateBooking({ ...payload, date: '۱۴۰۵/۰۹/۲۲' });
  assert.equal(checked.ok, true);
  if (checked.ok) assert.equal(checked.payload.date, '1405/09/22');
});

test('a validation error never repeats the value that failed', () => {
  const result = validateBooking({ ...payload, mobile: 'secret-value' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.problem.includes('secret-value'), false);
});

test('the clinic list never carries a name or a phone number', () => {
  const booking = store();
  const created = booking.create(payload);

  assert.match(created.reference, /^RP-2026-\d{4}$/);
  assert.equal(created.status, 'pending-confirmation');

  const listed = booking.list();
  assert.equal(listed.length, 1);
  const serialised = JSON.stringify(listed);
  assert.equal(serialised.includes('سارا آزمون'), false);
  assert.equal(serialised.includes('09121234567'), false);
  assert.equal('contact' in listed[0], false);

  // The contact detail is opened one request at a time, on purpose.
  assert.deepEqual(booking.openContact(created.reference), {
    fullName: 'سارا آزمون',
    mobile: '09121234567',
  });
  assert.equal(booking.openContact('RP-2026-0000'), null);
});

test('only the clinic moves a request out of pending', () => {
  const booking = store();
  const created = booking.create(payload);

  const confirmed = booking.updateStatus(created.reference, 'confirmed');
  assert.equal(confirmed?.status, 'confirmed');
  assert.equal(booking.updateStatus('RP-2026-0000', 'cancelled'), null);
});

test('a sealed contact cannot be opened under another reference', () => {
  const sealed = sealContact(KEY, 'RP-2026-1001', { fullName: 'الف', mobile: '09120000000' });
  assert.deepEqual(openContact(KEY, 'RP-2026-1001', sealed), {
    fullName: 'الف',
    mobile: '09120000000',
  });
  assert.throws(() => openContact(KEY, 'RP-2026-1002', sealed));
  assert.throws(() => openContact(readContactKey(Buffer.alloc(32, 8).toString('base64'))!, 'RP-2026-1001', sealed));
});

test('one address cannot flood the service', () => {
  let clock = 0;
  const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => clock });
  assert.equal(limiter.allow('1.2.3.4'), true);
  assert.equal(limiter.allow('1.2.3.4'), true);
  assert.equal(limiter.allow('1.2.3.4'), true);
  assert.equal(limiter.allow('1.2.3.4'), false);
  assert.equal(limiter.allow('5.6.7.8'), true);
  clock = 61_000;
  assert.equal(limiter.allow('1.2.3.4'), true);
});

test('the clinic token is compared without leaking its length or timing', () => {
  assert.equal(tokenMatches('abc', 'abc'), true);
  assert.equal(tokenMatches('abc', 'abd'), false);
  assert.equal(tokenMatches('abc', 'abcd'), false);
  assert.equal(tokenMatches(undefined, 'abc'), false);
  assert.equal(tokenMatches('abc', undefined), false);
  assert.equal(tokenMatches('', ''), false);
});
