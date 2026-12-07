import { expect, test } from '@playwright/test';

const ROOM_IDS = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
];

test('the Rooms tab lists all eight rooms', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');

  const roomsTab = page.getByRole('button', { name: /Rooms|اتاق/ }).first();
  await expect(roomsTab).toBeVisible();
  await roomsTab.click();

  await expect(page.getByTestId('rooms-experience')).toBeVisible();
  const buttons = page.getByTestId('rooms-list').locator('button');
  await expect(buttons).toHaveCount(ROOM_IDS.length);
  for (const id of ROOM_IDS) {
    await expect(page.getByTestId(`room-${id}`)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('every room can be entered and left again', async ({ page }) => {
  // Eight rooms, each entered and left: a slow test on a software renderer.
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();

  for (const id of ROOM_IDS) {
    const room = page.getByTestId(`room-${id}`);
    await room.click();
    await expect(room).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('rooms-active')).toBeVisible();

    await page.getByTestId('rooms-back').click();
    await expect(room).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('rooms-active')).toHaveCount(0);
  }
});

test('the rooms stay usable on a 320px screen and in Persian', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');

  await page.getByTestId('language-toggle-button').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  await page.getByRole('button', { name: /اتاق/ }).first().click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByTestId('room-anxiety-stress').click();
  await expect(page.getByTestId('rooms-active')).toBeVisible();
  await page.getByTestId('rooms-back').click();
  await expect(page.getByTestId('rooms-active')).toHaveCount(0);
});
