import { expect, test } from '@playwright/test';

test('the built app loads every asset and renders the home screen', async ({ page }) => {
  const failures: string[] = [];
  const consoleErrors: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400) {
      failures.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  await page.goto('/');
  await expect(page.getByTestId('daily-check-in')).toBeVisible();
  await expect(page.getByTestId('journal-vault')).toBeVisible();
  await expect(page.getByTestId('breathing-orb-button')).toBeVisible();

  // The 3D sanctuary is progressive: either a canvas mounts, or the 2D backdrop does.
  const canvasCount = await page.locator('canvas').count();
  test.info().annotations.push({
    type: 'webgl',
    description: canvasCount > 0 ? 'canvas mounted' : '2D fallback (no WebGL context)',
  });

  // Nothing may be loaded from a path that does not exist in this build.
  expect(failures).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('the Storyboard drawer opens with its five stages', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Storyboard' }).first().click();
  await expect(page.getByTestId('storyboard-dialog')).toBeVisible();
  await expect(page.getByTestId('storyboard-dialog').locator('article')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('the Persian layout switches direction and keeps the same screens', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('language-toggle-button').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('daily-check-in')).toBeVisible();
  await page.getByTestId('language-toggle-button').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
