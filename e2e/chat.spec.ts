import { expect, test, type Page } from '@playwright/test';

/*
 * The companion's chat behaviour, with a stubbed API.
 *
 * These tests are about the interface, not the model: every answer here is a
 * fixture, and none of it is evidence about Gemma 4. What they prove is the part
 * the model cannot: that a failure is shown as a failure with a retry, that the
 * send is closed while an answer is in flight, that the source label matches the
 * origin of the words, and that the chat fits a small and a large screen.
 */

const CHAT = 'https://chat.invalid.test/chat';

/*
 * The product opens in Persian when no choice is stored, and this suite tests
 * that default, so the Persian labels in these tests are the ones on screen.
 */
test.use({ storageState: { cookies: [], origins: [] } });

/** Point the built site at the stub before any of its code runs. */
const useStubApi = async (page: Page) => {
  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, CHAT);
};

const answer = (text: string) =>
  JSON.stringify({ kind: 'answer', text, room: null, model: '@cf/google/gemma-4-26b-a4b-it' });

/** Enter in the field submits its form, in either language. */
async function sendFirstMessage(page: Page, text: string) {
  await page.locator('#hub-companion-input').fill(text);
  await page.locator('#hub-companion-input').press('Enter');
}

test('a failed request is an error with a retry, never an answer', async ({ page }) => {
  await useStubApi(page);
  let calls = 0;
  await page.route(CHAT, async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"kind":"unavailable"}' });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/');
  await sendFirstMessage(page, 'این چند روز حالم گرفته است.');

  await expect(page.getByTestId('companion-source')).toHaveText('خطا — پاسخ مدل دریافت نشد');
  // The failure is in Persian, and it says plainly that it is not a model answer.
  await expect(page.getByTestId('companion-source')).toBeVisible();
  await expect(page.getByText('این پاسخ از مدل نیست').first()).toBeVisible();
  await expect(page.getByTestId('companion-retry')).toBeVisible();

  await page.getByTestId('companion-retry').click();
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل Gemma 4');
  await expect(page.getByTestId('companion-retry')).toHaveCount(0);
  expect(calls).toBe(2);
});

test('one message at a time: the input closes while the answer is in flight', async ({ page }) => {
  await useStubApi(page);
  let calls = 0;
  await page.route(CHAT, async (route) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ کند مدل') });
  });

  await page.goto('/');
  await sendFirstMessage(page, 'یک پیام');

  await expect(page.getByTestId('companion-pending')).toBeVisible();
  await expect(page.locator('#hub-companion-input')).toBeDisabled();
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل Gemma 4');
  await expect(page.locator('#hub-companion-input')).toBeEnabled();
  expect(calls).toBe(1);
});

test('the room chip travels with the message, and history stays in that room', async ({ page }) => {
  await useStubApi(page);
  const bodies: { room: unknown; history: { role: string; content: string }[] }[] = [];
  await page.route(CHAT, async (route) => {
    const sent = route.request().postDataJSON() as {
      room: unknown;
      history: { role: string; content: string }[];
    };
    bodies.push(sent);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ kind: 'answer', text: `پاسخ ${bodies.length}`, room: sent.room }),
    });
  });

  await page.goto('/');
  // The general companion first, then a room: the second room's history is empty.
  await sendFirstMessage(page, 'پیام عمومی');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل Gemma 4');

  await page.getByTestId('companion-room').getByRole('button', { name: 'درمان تروما و سوگ' }).click();
  await sendFirstMessage(page, 'پیام اتاق');
  await expect(page.getByTestId('companion-source').last()).toHaveText('پاسخ از مدل Gemma 4');

  expect(bodies).toHaveLength(2);
  expect(bodies[0].room).toBeNull();
  expect(bodies[1].room).toBe('trauma-grief');
  // The general turn is not carried into the room's conversation.
  expect(bodies[1].history.some((turn) => turn.content === 'پیام عمومی')).toBe(false);
});

for (const viewport of [
  { width: 360, height: 800 },
  { width: 393, height: 852 },
  { width: 1440, height: 900 },
]) {
  test(`the chat fits ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await useStubApi(page);
    await page.setViewportSize(viewport);
    await page.route(CHAT, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
    });

    await page.goto('/');
    await sendFirstMessage(page, 'پیام آزمایشی');
    await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل Gemma 4');

    const measured = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(measured.overflow).toBeLessThanOrEqual(1);

    await expect(page.locator('#hub-companion-input')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ارسال' })).toBeVisible();
    await expect(page.getByTestId('companion-room')).toBeVisible();
  });
}
