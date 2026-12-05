import test from 'node:test';
import assert from 'node:assert/strict';
import { isSealedPayload, openJson, sealJson } from './secureStore';

const PASSPHRASE = 'a long passphrase for the journal';
const SECRET = { mood: 'calm', note: 'private note', days: [1, 2, 3] };

test('sealJson and openJson round-trip a private entry', async () => {
  const sealed = await sealJson(PASSPHRASE, SECRET);
  assert.equal(sealed.v, 1);
  assert.ok(isSealedPayload(sealed));
  const opened = await openJson<typeof SECRET>(PASSPHRASE, sealed);
  assert.deepEqual(opened, SECRET);
});

test('the ciphertext does not contain the plain text', async () => {
  const sealed = await sealJson(PASSPHRASE, SECRET);
  const decoded = atob(sealed.data);
  assert.ok(!decoded.includes('private note'));
});

test('a wrong passphrase is rejected', async () => {
  const sealed = await sealJson(PASSPHRASE, SECRET);
  await assert.rejects(() => openJson('the wrong passphrase', sealed));
});

test('a modified ciphertext is rejected', async () => {
  const sealed = await sealJson(PASSPHRASE, SECRET);
  const bytes = atob(sealed.data);
  const tampered = `${bytes.slice(0, -1)}${bytes.endsWith('A') ? 'B' : 'A'}`;
  await assert.rejects(() => openJson(PASSPHRASE, { ...sealed, data: btoa(tampered) }));
});

test('a foreign object is not accepted as a sealed payload', () => {
  assert.equal(isSealedPayload({ v: 1, data: 'x' }), false);
  assert.equal(isSealedPayload(null), false);
  assert.equal(isSealedPayload('nope'), false);
});
