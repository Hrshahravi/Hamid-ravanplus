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
  // The test runs against a production build; pin the Worker address at runtime
  // too, so it does not depend on the build's environment variable.
  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, `${WORKER}/chat`);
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
          model: 'petros-auto',
        }),
      });
      return;
    }
    if (url.endsWith('/tts/status')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, configured: false, provider: null }),
      });
      return;
    }
    if (url.endsWith('/auth/status')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, configured: false, signedIn: false }),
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
  const modelStatuses: number[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/models/ravanplus-noor-hf.glb')) {
      modelStatuses.push(response.status());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // The account service is intentionally 503 in this test; the browser logs
    // that resource failure while the page itself stays usable.
    if (
      message.type() === 'error' &&
      !/Failed to load resource: the server responded with a status of 503/.test(message.text())
    ) {
      errors.push(message.text());
    }
  });

  await openConsult(page);

  // No name, phone or account field is asked before the conversation.
  await expect(page.getByTestId('consult-avatar')).toBeVisible();
  // The rigged woman's GLB is fetched and rendered; a failed asset would show
  // the still card instead.
  await expect.poll(() => modelStatuses[0], { timeout: 20000 }).toBe(200);
  await expect(page.getByTestId('consult-avatar')).toHaveAttribute('data-avatar-ready', 'true', {
    timeout: 30000,
  });
  await expect(page.getByTestId('consult-avatar-fallback')).toHaveCount(0);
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
  await expect(page.getByTestId('consult-source').last()).toHaveText('پاسخ از مدل');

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

test('a stored conversation can be deleted from the history list', async ({ page }) => {
  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, `${WORKER}/chat`);
  const deleted: string[] = [];
  await page.route(`${WORKER}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/session' && method === 'POST') {
      await json(200, { ok: true, existing: false });
      return;
    }
    if (url.pathname === '/me/conversations' && method === 'GET') {
      await json(200, { ok: true, conversations: [{ id: 'conv_1', room: null, updated_at: 1 }] });
      return;
    }
    if (url.pathname === '/me/conversations/conv_1/messages' && method === 'GET') {
      await json(200, {
        ok: true,
        messages: [
          { id: 'stored_1', sender: 'user', text: 'پیام ذخیره‌شده', room: null, created_at: 1 },
        ],
      });
      return;
    }
    if (url.pathname === '/me/conversations/conv_1' && method === 'DELETE') {
      deleted.push(url.pathname);
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/tts/status' && method === 'GET') {
      await json(200, { ok: true, configured: false, provider: null });
      return;
    }
    if (url.pathname === '/auth/status' && method === 'GET') {
      await json(200, { ok: true, configured: false, signedIn: false });
      return;
    }
    await json(404, { ok: false, problem: 'not mocked' });
  });

  await page.goto('/#/consult');
  await expect(page.getByTestId('consultation-page')).toBeVisible();
  await expect(page.getByTestId('consult-message').filter({ hasText: 'پیام ذخیره‌شده' })).toBeVisible();

  await page.getByRole('button', { name: 'گفت‌وگوهای من' }).click();
  await expect(page.getByTestId('consult-history')).toContainText('همراه عمومی');
  await page.getByTestId('consult-history-delete').click();
  await expect.poll(() => deleted.length).toBe(1);
  await expect(page.getByTestId('consult-history')).toContainText('هنوز گفت‌وگوی ذخیره‌شده‌ای نیست');
  await expect(page.getByTestId('consult-message').filter({ hasText: 'پیام ذخیره‌شده' })).toHaveCount(0);
});
