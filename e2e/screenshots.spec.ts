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
  // Enabling the vault is IndexedDB + encryption work; wait for it to finish
  // before reloading, or the screenshot can catch a half-saved vault.
  await expect(page.getByTestId('vault-state')).toHaveText('Unlocked');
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


// The clinic: the corridor and each of the eight rooms, so a screenshot of the
// 3D view exists for every stop of the corridor and every room.
const CLINIC_ROOMS = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
];

test('screenshot the clinic corridor and the eight rooms', async ({ page }, testInfo) => {
  // A screenshot per room on a software renderer is slow by nature.
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();
  await expect(page.getByTestId('clinic-scene')).toBeVisible();

  testInfo.annotations.push({
    type: 'webgl',
    description: (await page.locator('canvas').count()) > 0 ? 'canvas mounted' : 'no canvas',
  });

  await testInfo.attach('shot-clinic-corridor.png', {
    body: await page.screenshot({ fullPage: false }),
    contentType: 'image/png',
  });

  for (const id of CLINIC_ROOMS) {
    await page.getByTestId(`room-${id}`).click();
    await expect(page.getByTestId('rooms-active')).toBeVisible();
    await testInfo.attach(`shot-clinic-${id}.png`, {
      body: await page.screenshot({ fullPage: false }),
      contentType: 'image/png',
    });
    await page.getByTestId('rooms-back').click();
    await expect(page.getByTestId('rooms-active')).toHaveCount(0);
  }
});
