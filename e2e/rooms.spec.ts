import { expect, test } from '@playwright/test';

/*
 * These tests are about navigation: the eight rooms are listed, each one can be
 * entered and left, and the screen holds at 320 px. They deliberately run with
 * reduced motion, which is the app's own supported path to no 3D canvas, so a
 * software renderer is never asked to compile eight rooms in a row: that is what
 * made the enter/leave test wait past 270 s for a button the GPU had starved.
 * The rendered clinic is verified instead by the visual-review run, which walks
 * the same eight rooms on the same build and publishes what it saw.
 */
test.use({ reducedMotion: 'reduce' });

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
