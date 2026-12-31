import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildTherapistDirectorySeedSql,
  buildTherapistProvisioningSql,
  hashAccessCode,
  normalizeAccessCode,
  sqlLiteral,
  validateTherapistProvisioning,
} from './therapistProvisioning.ts';

test('provisioning accepts a real directory colleague and the clinic’s own name', () => {
  const checked = validateTherapistProvisioning({ id: 'hatami' });
  assert.equal(checked.ok, true);
  if (checked.ok) {
    assert.equal(checked.input.id, 'hatami');
    assert.equal(checked.input.displayName, 'منیره حاتمی');
    assert.equal(checked.input.directoryId, 'hatami');
  }
  assert.equal(validateTherapistProvisioning({ id: 'not-a-therapist' }).ok, false);
  assert.equal(validateTherapistProvisioning({ id: 'hatami', displayName: 'Name invented' }).ok, false);
  assert.equal(validateTherapistProvisioning({ id: 'hatami', directoryId: 'dana' }).ok, false);
  assert.equal(validateTherapistProvisioning(null).ok, false);
});

test('an access code is trimmed, bounded and never empty', () => {
  assert.equal(normalizeAccessCode('  the-clinic-code  '), 'the-clinic-code');
  assert.equal(normalizeAccessCode('short'), null);
  assert.equal(normalizeAccessCode('a'.repeat(201)), null);
  assert.equal(normalizeAccessCode('bad\ncode-with-newline'), null);
  assert.equal(normalizeAccessCode(42), null);
});

test('the row carries only the hash and is safe for a quoted name', () => {
  const checked = validateTherapistProvisioning({ id: 'hatami' });
  assert.equal(checked.ok, true);
  if (!checked.ok) return;
  const sql = buildTherapistProvisioningSql(checked.input, '  the-clinic-code  ');
  assert.match(sql, /INSERT OR REPLACE INTO therapists/);
  assert.match(sql, new RegExp(hashAccessCode('the-clinic-code')));
  assert.doesNotMatch(sql, /the-clinic-code/);
  assert.equal(sqlLiteral("سارا 'عباسی'"), "'سارا ''عباسی'''");
  assert.throws(() => buildTherapistProvisioningSql(checked.input, 'short'));
});

test('the directory seed inserts idempotent rows with an empty access-code hash', () => {
  const sql = buildTherapistDirectorySeedSql([
    { id: 'hatami', nameFa: 'منیره حاتمی' },
    { id: "sara 'abbasi'", nameFa: "سارا 'عباسی'" },
  ]);
  assert.match(sql, /INSERT OR IGNORE INTO therapists/);
  assert.match(sql, /'hatami', 'منیره حاتمی', 'hatami', ''/);
  assert.match(sql, /'sara ''abbasi''', 'سارا ''عباسی''', 'sara ''abbasi''', ''/);
  assert.doesNotMatch(sql, /INSERT OR REPLACE/);
});
