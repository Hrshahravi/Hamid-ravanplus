import { expect, test } from '@playwright/test';

// No stored language here: this file verifies the Persian first visit itself.
test.use({ storageState: { cookies: [], origins: [] } });

test('a first visit opens in Persian, right to left', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('daily-check-in')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('English is the secondary language and the choice survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('language-toggle-button').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await page.getByTestId('language-toggle-button').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
});

test('the eight rooms show in both languages at 320px without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');

  const openRooms = async (name: RegExp) => {
    await page.getByRole('button', { name }).first().click();
    await expect(page.getByTestId('rooms-list')).toBeVisible();
    await expect(page.getByTestId('rooms-list').locator('button')).toHaveCount(8);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  };

  await openRooms(/اتاق/);
  await page.getByTestId('language-toggle-button').click();
  await openRooms(/Rooms/);
});

test('the interface does not mix the two languages', async ({ page }) => {
  await page.goto('/');
  const persian = await page.locator('main').innerText();
  expect(persian).toMatch(/[\u0600-\u06FF]/);
  expect(persian).not.toMatch(/Welcome to a quiet space/);

  await page.getByTestId('language-toggle-button').click();
  const english = await page.locator('main').innerText();
  expect(english).toMatch(/Welcome to a quiet space|Daily check-in|check-in/i);
  expect(english).not.toMatch(/[\u0600-\u06FF]/);
});

test("Noor's opening greeting is Persian on a first visit and English only when chosen", async ({
  page,
}) => {
  await page.goto('/#/chat');
  const welcome = page.getByTestId('chat-message').filter({ hasText: 'سلام، من نور هستم' });
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText('روان‌شناس هوش مصنوعی روان‌پلاس');
  await expect(welcome).toContainText('دوست داری از کجا شروع کنیم؟');
  await expect(welcome).not.toContainText('Hello, I am Noor');

  await page.getByTestId('language-toggle-button').click();
  const englishWelcome = page.getByTestId('chat-message').first();
  await expect(englishWelcome).toContainText('Hello, I am Noor');
  await expect(englishWelcome).not.toContainText('سلام، من نور هستم');
});
