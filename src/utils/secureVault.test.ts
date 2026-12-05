import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportDocument,
  createJournalVault,
  createMemoryAdapter,
  readVaultConsent,
} from './secureVault';

const PASSPHRASE = 'a passphrase of my own choosing';
const ENTRIES = [
  { date: '2026-12-04', mood: 'calm' as const, note: 'private note', savedAt: 1 },
];

test('the vault saves entries and reads them back with the passphrase', async () => {
  const vault = createJournalVault(createMemoryAdapter());
  assert.equal(await vault.hasData(), false);
  await vault.save(PASSPHRASE, ENTRIES);
  assert.equal(await vault.hasData(), true);
  assert.deepEqual(await vault.load(PASSPHRASE), ENTRIES);
});

test('the vault rejects a wrong passphrase', async () => {
  const vault = createJournalVault(createMemoryAdapter());
  await vault.save(PASSPHRASE, ENTRIES);
  await assert.rejects(() => vault.load('not the passphrase'));
});

test('erase removes the sealed data completely', async () => {
  const vault = createJournalVault(createMemoryAdapter());
  await vault.save(PASSPHRASE, ENTRIES);
  await vault.erase();
  assert.equal(await vault.hasData(), false);
  assert.deepEqual(await vault.load(PASSPHRASE), []);
});

test('an encrypted export contains no plaintext note', async () => {
  const vault = createJournalVault(createMemoryAdapter());
  await vault.save(PASSPHRASE, ENTRIES);
  const sealed = await vault.readSealed();
  const exported = buildExportDocument({ entries: ENTRIES, sealed });
  const doc = JSON.parse(exported) as { encrypted: boolean; sealed?: unknown };
  assert.equal(doc.encrypted, true);
  assert.ok(exported.includes('"sealed"'));
  assert.ok(!exported.includes('private note'));
});

test('a plain export is labelled as not encrypted', () => {
  const exported = buildExportDocument({ entries: ENTRIES, sealed: null });
  const doc = JSON.parse(exported) as { encrypted: boolean };
  assert.equal(doc.encrypted, false);
});

test('consent is unknown when no browser storage exists', () => {
  assert.equal(readVaultConsent(), 'unknown');
});
