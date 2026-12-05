import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const NOTE = 'e2e private note';
const PASSPHRASE = 'e2e-passphrase-2026';

test('locking needs explicit consent and a long enough passphrase', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('vault-state')).toHaveText('Not locked');

  await page.locator('#vault-passphrase').fill('short');
  await expect(page.getByTestId('vault-submit')).toBeDisabled();

  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await expect(page.getByTestId('vault-submit')).toBeDisabled();

  await page.getByTestId('vault-consent').check();
  await expect(page.getByTestId('vault-submit')).toBeEnabled();
});

test('lock, reload, wrong passphrase, unlock, export and delete on real IndexedDB', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  // Save one real check-in, which is what the vault is meant to protect.
  await page.locator('#check-in-note').fill(NOTE);
  await page.getByTestId('check-in-save').click();
  await expect(page.getByTestId('check-in-history')).toBeVisible();

  // Enable the vault: entries must move out of the plain localStorage copy.
  await page.getByTestId('vault-consent').check();
  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await page.getByTestId('vault-submit').click();
  await expect(page.getByTestId('vault-state')).toHaveText('Unlocked');
  const plainCopy = await page.evaluate(() =>
    window.localStorage.getItem('ravanplus.checkins.v1'),
  );
  expect(plainCopy).toBeNull();

  // A refresh must come back locked, not empty-looking and not open.
  await page.reload();
  await expect(page.getByTestId('vault-state')).toHaveText('Locked');
  await expect(page.getByTestId('check-in-history')).toHaveCount(0);

  // A wrong passphrase must be refused and must reveal nothing.
  await page.locator('#vault-passphrase').fill('definitely-the-wrong-passphrase');
  await page.getByTestId('vault-submit').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('#check-in-note')).toHaveValue('');
  await expect(page.getByTestId('vault-state')).toHaveText('Locked');

  // The right passphrase brings the note back.
  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await page.getByTestId('vault-submit').click();
  await expect(page.getByTestId('vault-state')).toHaveText('Unlocked');
  await expect(page.locator('#check-in-note')).toHaveValue(NOTE);

  // The export must be a valid encrypted document with no plaintext note.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export my data' }).click(),
  ]);
  const path = await download.path();
  expect(path).not.toBeNull();
  const exported = await readFile(path as string, 'utf8');
  expect(exported).not.toContain(NOTE);
  const document = JSON.parse(exported) as {
    app?: string;
    encrypted?: boolean;
    sealed?: unknown;
  };
  expect(document.app).toBe('RavanPlus');
  expect(document.encrypted).toBe(true);
  expect(document.sealed).toBeTruthy();

  // Locking again hides the note without deleting it.
  await page.getByRole('button', { name: 'Lock again' }).click();
  await expect(page.getByTestId('vault-state')).toHaveText('Locked');
  await expect(page.locator('#check-in-note')).toHaveValue('');

  // Delete must clear the vault, the entries and the consent, and it must persist.
  await page.getByTestId('check-in-delete').click();
  await page.getByTestId('check-in-delete-confirm').click();
  await expect(page.getByTestId('vault-state')).toHaveText('Not locked');

  await page.reload();
  await expect(page.getByTestId('vault-state')).toHaveText('Not locked');
  await expect(page.getByTestId('check-in-history')).toHaveCount(0);
  await expect(page.locator('#check-in-note')).toHaveValue('');
  const cleared = await page.evaluate(() => ({
    entries: window.localStorage.getItem('ravanplus.checkins.v1'),
    consent: window.localStorage.getItem('ravanplus.vault.consent.v1'),
  }));
  expect(cleared.entries).toBeNull();
  expect(cleared.consent).toBeNull();

  expect(errors).toEqual([]);
});



test('consent persists, and a short or empty passphrase never enables the vault', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('vault-consent').check();
  await page.locator('#vault-passphrase').fill('short');
  await expect(page.getByTestId('vault-submit')).toBeDisabled();
  await page.locator('#vault-passphrase').fill('');
  await expect(page.getByTestId('vault-submit')).toBeDisabled();

  // After a refresh the consent is remembered, so only the passphrase is needed.
  await page.reload();
  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await expect(page.getByTestId('vault-submit')).toBeEnabled();
});

test('tampered sealed data is rejected and reveals nothing', async ({ page }) => {
  await page.goto('/');
  await page.locator('#check-in-note').fill(NOTE);
  await page.getByTestId('check-in-save').click();
  await page.getByTestId('vault-consent').check();
  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await page.getByTestId('vault-submit').click();
  await expect(page.getByTestId('vault-state')).toHaveText('Unlocked');

  // Flip a byte inside the sealed envelope, exactly as a tampering attempt would.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.open('ravanplus.vault', 1);
        request.onsuccess = () => {
          const database = request.result;
          const tx = database.transaction('sealed', 'readwrite');
          const store = tx.objectStore('sealed');
          const read = store.get('journal');
          read.onsuccess = () => {
            const record = read.result as { data: string } | undefined;
            if (record) {
              const flipped = record.data.endsWith('AA') ? 'BB' : 'AA';
              record.data = `${record.data.slice(0, -2)}${flipped}`;
              store.put(record, 'journal');
            }
          };
          tx.oncomplete = () => {
            database.close();
            resolve();
          };
          tx.onerror = () => {
            database.close();
            resolve();
          };
        };
        request.onerror = () => resolve();
      }),
  );

  await page.reload();
  await expect(page.getByTestId('vault-state')).toHaveText('Locked');
  await page.locator('#vault-passphrase').fill(PASSPHRASE);
  await page.getByTestId('vault-submit').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('#check-in-note')).toHaveValue('');
});
