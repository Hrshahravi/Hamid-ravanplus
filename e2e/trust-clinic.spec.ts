import { expect, test } from '@playwright/test';

const WORKER = 'https://ravanplus-chat.hrshahravi.workers.dev';

test.use({ storageState: { cookies: [], origins: [] } });

test('the public trust page states scope, privacy and real crisis resources without overflow', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/#/trust');
  await expect(page.getByTestId('trust-center')).toBeVisible();
  await expect(page.getByRole('heading', { name: /RavanPlus چگونه کار می‌کند/ })).toBeVisible();
  await expect(page.getByText(/نور یک دستیار هوش مصنوعی است، نه روان‌شناس دارای مجوز انسانی/)).toBeVisible();
  await expect(page.locator('a[href="https://findahelpline.com"]')).toBeVisible();
  await expect(page.locator('a[href="tel:123"]')).toBeVisible();
  await expect(page.locator('a[href="tel:988"]')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('the clinic portal loads requests with a token, updates status and reveals one contact', async ({
  page,
}) => {
  let requests = [
    {
      reference: 'RP-2026-1234',
      therapistId: 'hatami',
      therapistNameFa: 'منیره حاتمی',
      mode: 'in-person',
      date: '1405/09/22',
      window: '۹ تا ۱۱',
      status: 'pending-confirmation',
      createdAt: '2026-12-31T00:00:00.000Z',
      updatedAt: '2026-12-31T00:00:00.000Z',
    },
  ];
  let listedWithAuth = false;
  await page.route(`${WORKER}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/requests' && method === 'GET') {
      listedWithAuth = request.headers()['authorization'] === 'Bearer clinic-secret-token';
      await json(200, { requests });
      return;
    }
    if (url.pathname === '/api/requests/RP-2026-1234' && method === 'PATCH') {
      const body = request.postDataJSON() as { status?: string };
      requests = requests.map((item) =>
        item.reference === 'RP-2026-1234'
          ? { ...item, status: body.status ?? item.status }
          : item,
      );
      await json(200, { request: requests[0] });
      return;
    }
    if (url.pathname === '/api/requests/RP-2026-1234/contact' && method === 'GET') {
      await json(200, { reference: 'RP-2026-1234', fullName: 'سارا آزمون', mobile: '09121234567' });
      return;
    }
    await json(404, { problem: 'not mocked' });
  });

  await page.goto('/#/clinic');
  await expect(page.getByTestId('clinic-requests-panel')).toBeVisible();
  await page.getByTestId('clinic-token').fill('clinic-secret-token');
  await page.getByTestId('clinic-load').click();
  await expect(page.getByTestId('clinic-request')).toContainText('RP-2026-1234');
  await expect(page.getByTestId('clinic-status')).toContainText('در انتظار تأیید');
  expect(listedWithAuth).toBe(true);
  await expect(page.getByText('سارا آزمون')).toHaveCount(0);

  await page.getByTestId('clinic-confirm').click();
  await expect(page.getByTestId('clinic-status')).toContainText('تأییدشده');
  await page.getByTestId('clinic-contact-toggle').click();
  await expect(page.getByTestId('clinic-contact')).toContainText('سارا آزمون');
  await expect(page.getByTestId('clinic-contact')).toContainText('09121234567');
  await page.getByTestId('clinic-contact-toggle').click();
  await expect(page.getByTestId('clinic-contact')).toHaveCount(0);
});

test('pre-session matching suggests real clinic colleagues by stated specialties', async ({
  page,
}) => {
  await page.goto('/#/pathways');
  await expect(page.getByTestId('pre-session-matcher')).toBeVisible();
  await page.getByTestId('pre-session-toggle').click();
  await page.getByTestId('pre-session-need').fill('برای اضطراب و استرس و بی‌خوابی کمک می‌خواهم');
  await page.getByTestId('pre-session-submit').click();
  await expect(page.getByTestId('pre-session-results')).toBeVisible();
  await expect(page.getByTestId('pre-session-result').first()).toBeVisible();
  await expect(page.getByTestId('pre-session-results')).toContainText('نه تشخیص');
});
