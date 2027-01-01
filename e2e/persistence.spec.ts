import { expect, test } from '@playwright/test';

/*
 * Anonymous conversation persistence across refreshes and room separation.
 *
 * The Worker contract is mocked in memory here; this exercises the real
 * browser persistence code: POST /session, per-room conversation restore,
 * listing conversations and loading their messages after a reload.
 */

const WORKER = 'https://ravanplus-chat.hrshahravi.workers.dev';

interface StoredMessage {
  id: string;
  sender: 'user' | 'companion';
  source?: string | null;
  text: string;
  room: string | null;
  created_at: number;
}

interface StoredConversation {
  id: string;
  room: string | null;
  updated_at: number;
  messages: StoredMessage[];
}

test.use({ storageState: { cookies: [], origins: [] } });

test('room conversations are separate, stored on the Worker and restored after a refresh', async ({
  page,
}) => {
  const conversations: StoredConversation[] = [];
  let nextId = 1;
  let clock = 1_000;

  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, `${WORKER}/chat`);

  await page.route(`${WORKER}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (url.pathname === '/session' && (method === 'POST' || method === 'GET')) {
      await json(200, { ok: true, existing: false });
      return;
    }
    if (url.pathname === '/auth/status' && method === 'GET') {
      await json(200, { ok: true, configured: false, signedIn: false });
      return;
    }
    if (url.pathname === '/me/conversations' && method === 'GET') {
      await json(200, {
        ok: true,
        conversations: conversations
          .map((conversation) => ({
            id: conversation.id,
            room: conversation.room,
            updated_at: conversation.updated_at,
          }))
          .sort((a, b) => b.updated_at - a.updated_at),
      });
      return;
    }
    const messagesMatch = /^\/me\/conversations\/([^/]+)\/messages$/.exec(url.pathname);
    if (messagesMatch && method === 'GET') {
      const conversation = conversations.find((entry) => entry.id === messagesMatch[1]);
      if (!conversation) {
        await json(404, { ok: false, problem: 'No such conversation for this session.' });
        return;
      }
      await json(200, { ok: true, messages: conversation.messages });
      return;
    }
    const deleteMatch = /^\/me\/conversations\/([^/]+)$/.exec(url.pathname);
    if (deleteMatch && method === 'DELETE') {
      const index = conversations.findIndex((entry) => entry.id === deleteMatch[1]);
      if (index < 0) {
        await json(404, { ok: false, problem: 'No such conversation for this session.' });
        return;
      }
      conversations.splice(index, 1);
      await json(200, { ok: true });
      return;
    }
    if (url.pathname === '/chat' && method === 'POST') {
      const body = request.postDataJSON() as {
        message?: string;
        room?: string | null;
        conversationId?: string | null;
      };
      const room = typeof body.room === 'string' ? body.room : null;
      const text = typeof body.message === 'string' ? body.message : '';
      let conversation = body.conversationId
        ? conversations.find((entry) => entry.id === body.conversationId && entry.room === room)
        : undefined;
      if (!conversation) {
        conversation = {
          id: `conv_${nextId}`,
          room,
          updated_at: clock++,
          messages: [],
        };
        nextId += 1;
        conversations.push(conversation);
      }
      const answer = `پاسخ آزمایشی برای ${room ?? 'عمومی'}: ${text}`;
      conversation.messages.push(
        {
          id: `msg_u_${clock}`,
          sender: 'user',
          text,
          room,
          created_at: clock++,
        },
        {
          id: `msg_c_${clock}`,
          sender: 'companion',
          source: 'model',
          text: answer,
          room,
          created_at: clock++,
        },
      );
      conversation.updated_at = clock++;
      await json(200, {
        kind: 'answer',
        text: answer,
        room,
        model: 'petros-auto',
        conversationId: conversation.id,
      });
      return;
    }
    await json(404, { ok: false, problem: 'not mocked' });
  });

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/#/chat/anxiety-stress');
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  const input = page.locator('#companion-input');
  await input.fill('پیام اتاق گروه‌درمانی');
  await input.press('Enter');
  await expect(page.getByText(/پاسخ آزمایشی برای anxiety-stress/)).toBeVisible();

  // Another room has its own conversation and none of the first room's turns.
  await page.getByTestId('chat-room-trauma-grief').click();
  await expect(page).toHaveURL(/#\/chat\/trauma-grief$/);
  await expect(page.getByTestId('chat-message')).toHaveCount(0);
  await input.fill('پیام اتاق سوگ');
  await input.press('Enter');
  await expect(page.getByText(/پاسخ آزمایشی برای trauma-grief/)).toBeVisible();
  await expect(page.getByText('پیام اتاق گروه‌درمانی', { exact: true })).toHaveCount(0);

  expect(conversations).toHaveLength(2);
  expect(conversations.map((entry) => entry.room).sort()).toEqual([
    'anxiety-stress',
    'trauma-grief',
  ]);

  // A full refresh restores the room's stored conversation from the Worker.
  await page.reload();
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  await expect(page.getByText(/پاسخ آزمایشی برای trauma-grief/)).toBeVisible();
  await expect(page.getByText('پیام اتاق سوگ', { exact: true })).toBeVisible();
  await expect(page.getByText('پیام اتاق گروه‌درمانی', { exact: true })).toHaveCount(0);

  // Moving back to the first room restores that room's own conversation.
  await page.getByTestId('chat-room-anxiety-stress').click();
  await expect(page).toHaveURL(/#\/chat\/anxiety-stress$/);
  await expect(page.getByText(/پاسخ آزمایشی برای anxiety-stress/)).toBeVisible();
  await expect(page.getByText('پیام اتاق گروه‌درمانی', { exact: true })).toBeVisible();
  await expect(page.getByText('پیام اتاق سوگ', { exact: true })).toHaveCount(0);

  expect(errors).toEqual([]);
});
