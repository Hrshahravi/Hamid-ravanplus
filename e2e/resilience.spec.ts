import { expect, test } from '@playwright/test';

/*
 * What the visitor sees when the page cannot be drawn.
 *
 * A single unexpected exception used to leave #root empty — a blank page with
 * nothing to read and nothing to press. The boundary is exercised here by making
 * one call the hero relies on throw, which is exactly what an unexpected error
 * looks like from inside the tree.
 */

test('a render error shows a readable page, not a blank one', async ({ page }) => {
  await page.addInitScript(() => {
    Date.prototype.toLocaleDateString = () => {
      throw new Error('forced render failure');
    };
  });
  await page.goto('/');

  const fallback = page.getByTestId('app-error');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('نمایش این صفحه متوقف شد');
  await expect(fallback).toContainText('Drawing this page stopped');

  // It must not be a dead end: a reload, and the crisis lines, always.
  await expect(fallback.getByRole('button', { name: /Reload|بارگذاری دوباره/ })).toBeVisible();
  await expect(fallback.getByRole('link', { name: /Crisis lines|خط بحران/ })).toBeVisible();

  // Nothing personal is left on screen by the fallback itself.
  await expect(page.locator('body')).not.toContainText('ravanplus.checkins');
});

test('the working page is never replaced by the fallback', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  await expect(page.getByTestId('app-error')).toHaveCount(0);
  await expect(page.getByTestId('sanctuary-hero')).toBeVisible();
  await expect(page.getByTestId('daily-check-in')).toBeVisible();
  expect(errors).toEqual([]);
});
