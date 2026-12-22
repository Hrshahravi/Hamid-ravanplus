import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  contactKeyBytes,
  normalizeMobile,
  openContact,
  sealContact,
  tokenMatches,
  validateBookingPayload,
} from './bookingApi.ts';

const payload = {
  therapistId: 'hatami',
  therapistNameFa: 'منیره حاتمی',
  mode: 'in-person',
  date: '1405/09/22',
  window: '۹ تا ۱۱',
  fullName: 'کاربر آزمایشی',
  mobile: '09123456789',
};

const key = contactKeyBytes(btoa(String.fromCharCode(...new Uint8Array(32).fill(7))));

test('a booking payload is validated without echoing a value that failed', () => {
  assert.equal(validateBookingPayload(payload).ok, true);
  assert.equal(validateBookingPayload(null).ok, false);
  assert.equal(validateBookingPayload({ ...payload, mode: 'telephone' }).ok, false);
  assert.equal(validateBookingPayload({ ...payload, date: '1405/13/01' }).ok, false);
  assert.equal(normalizeMobile('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '09123456789');
  assert.equal(normalizeMobile('9123456789'), '09123456789');
  assert.equal(normalizeMobile('12345'), null);
  const failed = validateBookingPayload({ ...payload, mobile: 'secret-value' });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.doesNotMatch(failed.problem, /secret-value/);
});

test('a sealed contact opens only for its own request reference', async () => {
  assert.ok(key);
  if (!key) return;
  const sealed = await sealContact(key, 'RP-2026-1001', {
    fullName: 'کاربر آزمایشی',
    mobile: '09123456789',
  });
  assert.match(sealed, /^v1\./);
  assert.deepEqual(await openContact(key, 'RP-2026-1001', sealed), {
    fullName: 'کاربر آزمایشی',
    mobile: '09123456789',
  });
  assert.equal(await openContact(key, 'RP-2026-1002', sealed), null);
  const wrongKey = new Uint8Array(32).fill(8);
  assert.equal(await openContact(wrongKey, 'RP-2026-1001', sealed), null);
  assert.equal(contactKeyBytes('short'), null);
  assert.equal(contactKeyBytes(undefined), null);
});

test('the clinic token is compared without accepting a prefix or an empty token', async () => {
  assert.equal(await tokenMatches('the-clinic-token', 'the-clinic-token'), true);
  assert.equal(await tokenMatches('the-clinic-token-prefix', 'the-clinic-token'), false);
  assert.equal(await tokenMatches('', 'the-clinic-token'), false);
  assert.equal(await tokenMatches('the-clinic-token', ''), false);
});
