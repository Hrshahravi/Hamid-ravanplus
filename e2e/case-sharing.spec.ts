import { expect, test } from '@playwright/test';

/*
 * The private case file and therapist sharing, exercised through the real
 * browser UI with the Worker's HTTP contract mocked. The live Worker is checked
 * separately; this suite proves the browser sends consent, shows the exact
 * summary, and lets the visitor revoke or delete it.
 */

const WORKER = 'https://ravanplus-chat.hrshahravi.workers.dev';

test.use({ storageState: { cookies: [], origins: [] } });

interface RecordView {
  id: string;
  version: number;
  createdAt: number;
  sourceMessageCount: number;
  userReported: {
    messageId: string;
    conversationId: string;
    room: string | null;
    text: string;
    createdAt: number;
  }[];
  aiInterpretation: { text: string; generatedBy: string; label: 'ai_interpretation' };
  corrections: string | null;
}

test('a case file is corrected, shared only with consent, read by its therapist and deleted', async ({
  page,
}) => {
  let record: RecordView | null = null;
  let shares: {
    id: string;
    therapist_id: string;
    summary_id: string;
    include_messages: number;
    granted_at: number;
    revoked_at: number | null;
  }[] = [];
  let sharedMessages: { id: string; sender: 'user' | 'companion'; text: string }[] = [];
  const shareBodies: Record<string, unknown>[] = [];
  const profileBodies: Record<string, unknown>[] = [];
  let profile: Record<string, string> = {};

  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, `${WORKER}/chat`);

  await page.route(`${WORKER}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });

    if (url.pathname === '/session' && method === 'POST') {
      await json(200, { ok: true, existing: false });
      return;
    }
    if (url.pathname === '/auth/status' && method === 'GET') {
      await json(200, { ok: true, configured: false, signedIn: false });
      return;
    }
    if (url.pathname === '/me/conversations' && method === 'GET') {
      await json(200, { ok: true, conversations: [] });
      return;
    }
    if (url.pathname === '/me/profile' && method === 'GET') {
      await json(200, { ok: true, profile: Object.keys(profile).length > 0 ? profile : null });
      return;
    }
    if (url.pathname === '/me/profile' && method === 'PATCH') {
      const body = request.postDataJSON() as Record<string, unknown>;
      profileBodies.push(body);
      for (const [key, value] of Object.entries(body)) {
        if (typeof value === 'string' && value.trim()) profile[key] = value.trim();
        else delete profile[key];
      }
      await json(200, { ok: true, saved: Object.keys(body) });
      return;
    }
    if (url.pathname === '/me/export' && method === 'GET') {
      await json(200, {
        ok: true,
        exportedAt: Date.now(),
        profile: Object.keys(profile).length > 0 ? profile : null,
        conversations: [],
        messages: [],
        cases: record ? [record] : [],
        shares,
      });
      return;
    }
    if (url.pathname === '/me/account' && method === 'DELETE') {
      profile = {};
      record = null;
      shares = [];
      sharedMessages = [];
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/me/case' && method === 'GET') {
      await json(200, {
        ok: true,
        record,
        versions: record ? [{ version: record.version, created_at: record.createdAt }] : [],
      });
      return;
    }
    if (url.pathname === '/me/case/summary' && method === 'POST') {
      record = {
        id: 'case_1',
        version: 1,
        createdAt: Date.now(),
        sourceMessageCount: 1,
        userReported: [
          {
            messageId: 'msg_1',
            conversationId: 'conv_1',
            room: 'child-adolescent',
            text: 'نگران خوابم',
            createdAt: Date.now(),
          },
        ],
        aiInterpretation: {
          text: 'تفسیر آزمایشی از نوشته‌های شما',
          generatedBy: 'petros-auto',
          label: 'ai_interpretation',
        },
        corrections: null,
      };
      await json(200, { ok: true, record });
      return;
    }
    if (/^\/me\/case\/[^/]+\/correction$/.test(url.pathname) && method === 'PATCH') {
      const body = request.postDataJSON() as { correction?: string };
      if (record) record.corrections = typeof body.correction === 'string' ? body.correction.trim() : null;
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/me/shares' && method === 'GET') {
      await json(200, { ok: true, shares });
      return;
    }
    if (url.pathname === '/me/shares' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>;
      shareBodies.push(body);
      shares = [
        ...shares,
        {
          id: 'share_1',
          therapist_id: String(body.therapistId ?? ''),
          summary_id: String(body.summaryId ?? ''),
          include_messages: body.includeMessages === true ? 1 : 0,
          granted_at: Date.now(),
          revoked_at: null,
        },
      ];
      if (body.includeMessages === true) {
        sharedMessages = [
          { id: 'msg_1', sender: 'user', text: 'نگران خوابم' },
          { id: 'msg_2', sender: 'companion', text: 'پاسخ آزمایشی' },
        ];
      }
      await json(200, { ok: true, id: 'share_1' });
      return;
    }
    if (/^\/me\/shares\/[^/]+$/.test(url.pathname) && method === 'DELETE') {
      shares = shares.map((share) => ({ ...share, revoked_at: Date.now() }));
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/therapist/session' && method === 'POST') {
      await json(200, { ok: true, name: 'منیره حاتمی' });
      return;
    }
    if (url.pathname === '/therapist/session' && method === 'DELETE') {
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/therapist/cases' && method === 'GET') {
      await json(200, {
        ok: true,
        cases: shares
          .filter((share) => share.revoked_at === null && record)
          .map((share) => ({
            shareId: share.id,
            userId: 'anon_test',
            record,
            messages: share.include_messages === 1 ? sharedMessages : undefined,
          })),
      });
      return;
    }
    if (url.pathname === '/me/case' && method === 'DELETE') {
      record = null;
      shares = [];
      sharedMessages = [];
      await json(200, { ok: true });
      return;
    }
    await json(404, { ok: false, problem: 'not mocked' });
  });

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/#/consult');
  await expect(page.getByTestId('consultation-page')).toBeVisible();
  await page.getByRole('button', { name: 'پروندهٔ خصوصی من' }).click();
  await expect(page.getByTestId('private-case-panel')).toBeVisible();
  await expect(page.getByTestId('case-empty')).toBeVisible();

  // The anonymous profile is optional, saved on the Worker and restored after
  // a full page refresh in the same session.
  await expect(page.getByTestId('profile-panel')).toBeVisible();
  await page.getByTestId('profile-nickname').fill('مهتاب');
  await page.getByTestId('profile-age_range').fill('بزرگسال');
  await page.getByTestId('profile-goals').fill('خواب بهتر');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-note')).toContainText('ذخیره شد');
  expect(profileBodies.at(-1)?.nickname).toBe('مهتاب');
  expect(profileBodies.at(-1)?.age_range).toBe('بزرگسال');
  expect(profileBodies.at(-1)?.goals).toBe('خواب بهتر');

  await page.reload();
  await expect(page.getByTestId('consultation-page')).toBeVisible();
  await page.getByRole('button', { name: 'پروندهٔ خصوصی من' }).click();
  await expect(page.getByTestId('private-case-panel')).toBeVisible();
  await expect(page.getByTestId('profile-nickname')).toHaveValue('مهتاب');
  await expect(page.getByTestId('profile-age_range')).toHaveValue('بزرگسال');
  await expect(page.getByTestId('profile-goals')).toHaveValue('خواب بهتر');

  // A new summary comes from the model endpoint and keeps the two parts apart.
  await page.getByTestId('case-make-summary').click();
  await expect(page.getByTestId('case-version')).toContainText('نسخهٔ ۱');
  await expect(page.getByTestId('case-user-statement')).toHaveText('نگران خوابم');
  await expect(page.getByTestId('case-ai-interpretation')).toContainText('تفسیر آزمایشی');

  // The visitor can correct the record without overwriting their own words.
  await page.getByTestId('case-correction').fill('فقط شب‌ها بیدارم');
  await page.getByTestId('case-save-correction').click();
  await expect(page.getByTestId('case-saved-correction')).toContainText('فقط شب‌ها بیدارم');

  // The printable summary export is generated on the device.
  const caseDownload = page.waitForEvent('download');
  await page.getByTestId('case-export').click();
  await caseDownload;
  await expect(page.getByTestId('case-note')).toContainText('فایل قابل چاپ');

  // Sharing needs a chosen therapist and explicit consent; messages are optional.
  await page.getByTestId('case-therapist').selectOption('hatami');
  await page.getByTestId('case-include-messages').check();
  await page.getByTestId('case-consent').check();
  await expect(page.getByTestId('case-guardian-consent')).toBeVisible();
  await page.getByTestId('case-guardian-consent').check();
  await page.getByTestId('case-share-button').click();
  await expect(page.getByTestId('case-share')).toContainText('منیره حاتمی');
  await expect(page.getByTestId('case-share')).toContainText('فعال');
  expect(shareBodies[0]?.consent).toBe(true);
  expect(shareBodies[0]?.includeMessages).toBe(true);
  expect(shareBodies[0]?.guardianConsent).toBe(true);
  expect(shareBodies[0]?.summaryId).toBe('case_1');

  // The therapist signs in with their code and sees only what was shared.
  await page.getByTestId('therapist-portal-toggle').click();
  await page.getByTestId('therapist-code').fill('clinic-code');
  await page.getByTestId('therapist-login').click();
  await expect(page.getByTestId('therapist-name')).toContainText('منیره حاتمی');
  await expect(page.getByTestId('therapist-case')).toContainText('نسخهٔ ۱');
  await expect(page.getByTestId('therapist-case-statement')).toHaveText('نگران خوابم');
  await expect(page.getByTestId('therapist-case-interpretation')).toContainText('تفسیر آزمایشی');
  await expect(page.getByTestId('therapist-case-message').first()).toContainText('نگران خوابم');
  await page.getByTestId('therapist-logout').click();
  await expect(page.getByTestId('therapist-code')).toBeVisible();

  // Revoking is immediate and leaves the share in the list as revoked.
  await page.getByTestId('case-revoke').click();
  await expect(page.getByTestId('case-share')).toContainText('لغوشده');
  await expect(page.getByTestId('case-revoke')).toHaveCount(0);

  // Deleting the whole case file removes every version and every share.
  await page.getByTestId('case-delete').click();
  await expect(page.getByTestId('case-delete-confirm')).toBeVisible();
  await page.getByTestId('case-delete-confirm-button').click();
  await expect(page.getByTestId('case-empty')).toBeVisible();
  await expect(page.getByTestId('case-shares')).toHaveCount(0);

  // The anonymous account can download its data and then delete the account.
  const accountDownload = page.waitForEvent('download');
  await page.getByTestId('account-export').click();
  await accountDownload;
  await expect(page.getByTestId('account-note')).toContainText('دانلود شد');
  await page.getByTestId('account-delete').click();
  await expect(page.getByTestId('account-delete-confirm')).toBeVisible();
  await page.getByTestId('account-delete-confirm-button').click();
  await expect(page.getByTestId('account-note')).toContainText('حساب و همهٔ داده‌های آن حذف شد');
  await expect(page.getByTestId('profile-nickname')).toHaveValue('');

  expect(errors).toEqual([]);
});
