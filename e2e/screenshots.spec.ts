import { expect, test } from '@playwright/test';

const SHOTS = [
  { name: 'home-en-390', width: 390, height: 844, fa: false },
  { name: 'home-fa-390', width: 390, height: 844, fa: true },
  { name: 'nav-320', width: 320, height: 640, fa: false },
  { name: 'home-768', width: 768, height: 1024, fa: false },
  { name: 'desktop-1440', width: 1440, height: 900, fa: false },
];

for (const shot of SHOTS) {
  test(`screenshot ${shot.name}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: shot.width, height: shot.height });
    await page.goto('/');
    if (shot.fa) await page.getByTestId('language-toggle-button').click();
    await expect(page.getByTestId('daily-check-in')).toBeVisible();
    const buffer = await page.screenshot({ fullPage: true });
    await testInfo.attach(`shot-${shot.name}.png`, {
      body: buffer,
      contentType: 'image/png',
    });
  });
}

test('screenshot vault locked and journal unlocked', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#check-in-note').fill('visual check');
  await page.getByTestId('check-in-save').click();
  await page.getByTestId('vault-consent').check();
  await page.locator('#vault-passphrase').fill('visual-passphrase-2026');
  await page.getByTestId('vault-submit').click();
  await page.reload();
  await expect(page.getByTestId('vault-state')).toHaveText('Locked');
  await testInfo.attach('shot-vault-locked.png', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });

  await page.locator('#vault-passphrase').fill('visual-passphrase-2026');
  await page.getByTestId('vault-submit').click();
  await expect(page.getByTestId('vault-state')).toHaveText('Unlocked');
  await testInfo.attach('shot-journal-unlocked.png', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
});
