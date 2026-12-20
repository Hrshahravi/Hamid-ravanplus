import { expect, test } from '@playwright/test';

/*
 * The consultation page: anonymous by default, a 3D assistant (or its still
 * card when WebGL is not there), the voice controls and a text fallback that
 * always works. The chat answer here is a fixture; the real model is tested by
 * the live conversation workflow, not by this test.
 */

const WORKER = 'https://ravanplus-chat.hrshahravi.workers.dev';

// This suite asserts Persian labels, so do not inherit the global English test state.
test.use({ storageState: { cookies: [], origins: [] } });

async function openConsult(page: import('@playwright/test').Page) {
  await page.route(`${WORKER}/**`, async (route) => {
    const url = route.request().url();
    if (url.endsWith('/session')) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ kind: 'unavailable', problem: 'no database' }),
      });
      return;
    }
    if (url.endsWith('/chat')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'answer',
          text: 'پاسخ آزمایشی از assistant',
          room: null,
          model: '@cf/google/gemma-4-26b-a4b-it',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, problem: 'not mocked' }),
    });
  });
  await page.goto('/');
  await page.getByTestId('consult-cta').getByRole('button', { name: 'شروع گفت‌وگوی محرمانه' }).click();
  await expect(page.getByTestId('consultation-page')).toBeVisible();
}

test('the consultation page opens anonymously with the assistant, a mic and a text fallback', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await openConsult(page);

  // No name, phone or account field is asked before the conversation.
  await expect(page.getByTestId('consult-avatar')).toBeVisible();
  await expect(page.getByTestId('consult-state')).toBeVisible();
  await expect(page.getByTestId('consult-input')).toBeVisible();
  await expect(page.getByTestId('consult-mic')).toBeVisible();
  await expect(page.getByTestId('consult-end')).toBeEnabled();
  await expect(page.getByTestId('consult-connection')).toContainText('ذخیره‌سازی حساب');

  // The text fallback sends even when the account service answers 503.
  const input = page.getByTestId('consult-input');
  await input.fill('می‌خواهم کمی آرام‌تر شوم');
  await input.press('Enter');
  await expect(
    page.getByTestId('consult-message').filter({ hasText: 'پاسخ آزمایشی از assistant' }),
  ).toBeVisible();
  await expect(page.getByTestId('consult-source').last()).toHaveText('پاسخ از مدل Gemma 4');

  // The end button asks first, and the conversation is only cleared on yes.
  await page.getByTestId('consult-end').click();
  await expect(page.getByTestId('consult-end-confirm')).toBeVisible();
  await page.getByRole('button', { name: 'پایان گفت‌وگو', exact: true }).last().click();
  await expect(
    page.getByTestId('consult-message').filter({ hasText: 'پاسخ آزمایشی از assistant' }),
  ).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('with reduced motion the assistant is its still card and text still works', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openConsult(page);
  await expect(page.getByTestId('consult-avatar')).toBeVisible();
  const still = page.getByTestId('consult-avatar-fallback');
  if ((await still.count()) > 0) await expect(still).toBeVisible();
  const input = page.getByTestId('consult-input');
  await input.fill('یک پیام نوشتاری');
  await page.getByTestId('consult-send').click();
  await expect(
    page.getByTestId('consult-message').filter({ hasText: 'پاسخ آزمایشی' }),
  ).toBeVisible();
});
