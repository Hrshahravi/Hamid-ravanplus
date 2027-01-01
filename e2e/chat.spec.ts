import { expect, test, type Page } from '@playwright/test';

/*
 * The companion's own page, with a stubbed API.
 *
 * These tests are about the interface, not the model: every answer here is a
 * fixture, and none of it is evidence about the model. What they prove is the part
 * the model cannot: that the chat is its own route at `#/chat` and
 * `#/chat/<roomId>`, that a failure is shown as a failure with a retry, that
 * the send is closed while an answer is in flight, that the source label
 * matches the origin of the words, that a room's history stays in that room,
 * that resetting asks first, and that the page fits small and large screens.
 */

const CHAT = 'https://chat.invalid.test/chat';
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
  // The chat page also opens the anonymous account service at the same origin.
  // Answer those two calls here so a test can assert that the chat made no
  // failed request; the test's own /chat route still takes precedence.
  await page.route('https://chat.invalid.test/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/session' && request.method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"existing":false}',
      });
      return;
    }
    if (path === '/me/conversations' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"conversations":[]}',
      });
      return;
    }
    if (path === '/tts/status' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"configured":false,"provider":null}',
      });
      return;
    }
    if (path === '/auth/status' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"configured":false,"signedIn":false,"name":null,"email":null}',
      });
      return;
    }
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: '{"ok":false,"problem":"not mocked"}',
    });
  });
};

const answer = (text: string, room: string | null = null) =>
  JSON.stringify({ kind: 'answer', text, room, model: 'petros-auto' });

/** A short audible tone as a real WAV, used to test the server voice player. */
function toneWav(seconds = 1, sampleRate = 24000): Buffer {
  const samples = Math.floor(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index += 1) {
    const value = Math.round(Math.sin((2 * Math.PI * 220 * index) / sampleRate) * 5000);
    buffer.writeInt16LE(value, 44 + index * 2);
  }
  return buffer;
}

/** Enter in the field sends; Shift+Enter was pressed before it in its own test. */
async function sendMessage(page: Page, text: string) {
  const input = page.locator('#companion-input');
  await input.fill(text);
  // Wait for React to commit the draft: Enter's handler reads that state, and
  // pressing it in the same tick as fill can otherwise see an empty draft.
  await expect(input.locator('xpath=ancestor::form').locator('button[type="submit"]')).toBeEnabled();
  await input.press('Enter');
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

  await page.goto('/#/chat');
  await sendMessage(page, 'این چند روز حالم گرفته است.');

  await expect(page.getByTestId('companion-source')).toHaveText('خطا — پاسخ مدل دریافت نشد');
  // The failure is in Persian, and it says plainly that it is not a model answer.
  await expect(page.getByTestId('companion-source')).toBeVisible();
  await expect(page.getByText('این پاسخ از مدل نیست').first()).toBeVisible();
  await expect(page.getByTestId('companion-retry')).toBeVisible();

  await page.getByTestId('companion-retry').click();
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await expect(page.getByTestId('companion-retry')).toHaveCount(0);
  expect(calls).toBe(2);
});

test('one message at a time: the input closes while the answer is in flight', async ({ page }) => {
  await useStubApi(page);
  let calls = 0;
  await page.route(CHAT, async (route) => {
    calls += 1;
    // Long enough that the in-flight assertions cannot race the response on a
    // loaded CI runner; the test releases the answer by waiting out this delay.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ کند مدل') });
  });

  await page.goto('/#/chat');
  await sendMessage(page, 'یک پیام');

  await expect(page.getByTestId('companion-pending')).toBeVisible();
  await expect(page.locator('#companion-input')).toBeDisabled();
  // The hologram says the answer is being thought about while it is in flight.
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('در حال اندیشیدن');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await expect(page.locator('#companion-input')).toBeEnabled();
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما');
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

  await page.goto('/#/chat');
  // The general companion first, then a room: the second room's history is empty.
  await sendMessage(page, 'پیام عمومی');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');

  await page.getByTestId('companion-room').getByRole('button', { name: 'درمان تروما و سوگ' }).click();
  await expect(page).toHaveURL(/#\/chat\/trauma-grief$/);
  await expect(page.getByTestId('chat-room-title')).toHaveText('درمان تروما و سوگ');
  // The general turn is not carried into the room's conversation.
  await expect(page.getByTestId('chat-message')).toHaveCount(0);

  await sendMessage(page, 'پیام اتاق');
  await expect(page.getByTestId('companion-source').last()).toHaveText('پاسخ از مدل');

  expect(bodies).toHaveLength(2);
  expect(bodies[0].room).toBeNull();
  expect(bodies[1].room).toBe('trauma-grief');
  expect(bodies[1].history.some((turn) => turn.content === 'پیام عمومی')).toBe(false);
});

test('a room opens the chat on its own page, and back and refresh keep their place', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();
  await page.getByTestId('room-child-adolescent').click();
  await page.getByTestId('room-open-chat').click();

  await expect(page).toHaveURL(/#\/chat\/child-adolescent$/);
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  await expect(page.getByTestId('chat-room-title')).toHaveText('روان‌شناسی کودک و نوجوان');
  // The consultant of that room is the companion named on the page.
  await expect(page.getByTestId('chat-ai-name')).toContainText('نور');
  await expect(page.getByTestId('chat-availability')).toContainText('متصل');

  // A refresh stays in the same room's conversation.
  await page.reload();
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  await expect(page).toHaveURL(/#\/chat\/child-adolescent$/);
  await expect(page.getByTestId('chat-room-title')).toHaveText('روان‌شناسی کودک و نوجوان');

  // The browser's back button returns to the rooms from the history.
  await page.goBack();
  await expect(page).toHaveURL(/#\/rooms$/);
  await expect(page.getByTestId('rooms-experience')).toBeVisible();

  // The page's own back button leads to the same rooms screen.
  await page.getByTestId('room-child-adolescent').click();
  await page.getByTestId('room-open-chat').click();
  await expect(page).toHaveURL(/#\/chat\/child-adolescent$/);
  await page.getByTestId('chat-back').click();
  await expect(page).toHaveURL(/#\/rooms$/);
  await expect(page.getByTestId('rooms-experience')).toBeVisible();
});

test('reset asks first, and only clears the conversation it was asked about', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    const sent = route.request().postDataJSON() as { room: unknown };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ kind: 'answer', text: 'پاسخ آزمایشی مدل', room: sent.room }),
    });
  });

  await page.goto('/#/chat/trauma-grief');
  await sendMessage(page, 'پیام اتاق برای پاک‌شدن');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');

  await page.getByTestId('chat-reset').click();
  await expect(page.getByTestId('chat-reset-confirm')).toBeVisible();
  await page.getByTestId('chat-reset-cancel').click();
  await expect(page.getByTestId('chat-reset-confirm')).toHaveCount(0);
  await expect(page.getByTestId('chat-message')).toHaveCount(2);

  await page.getByTestId('chat-reset').click();
  await page.getByTestId('chat-reset-confirm-button').click();
  await expect(page.getByTestId('chat-reset-confirm')).toHaveCount(0);
  await expect(page.getByTestId('chat-message')).toHaveCount(0);
  await expect(page.getByTestId('chat-room-intro')).toBeVisible();
  await expect(page.getByText('پیام اتاق برای پاک‌شدن')).toHaveCount(0);
});

test('Shift+Enter starts a new line, and Enter sends the whole message', async ({ page }) => {
  await useStubApi(page);
  const bodies: { message: string }[] = [];
  await page.route(CHAT, async (route) => {
    bodies.push(route.request().postDataJSON() as { message: string });
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  const input = page.locator('#companion-input');
  await input.fill('خط اول');
  await input.press('Shift+Enter');
  await input.type('خط دوم');
  await expect(input).toHaveValue('خط اول\nخط دوم');
  expect(bodies).toHaveLength(0);

  await expect(input.locator('xpath=ancestor::form').locator('button[type="submit"]')).toBeEnabled();
  await input.press('Enter');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  expect(bodies).toHaveLength(1);
  expect(bodies[0].message).toBe('خط اول\nخط دوم');
  await expect(input).toHaveValue('');
});

test('one tap asks for microphone permission and starts listening immediately', async ({ page }) => {
  await useStubApi(page);
  await page.addInitScript(() => {
    const state = { micCalls: 0, recognitionStarts: 0 };
    (window as unknown as { __MIC_TEST__: typeof state }).__MIC_TEST__ = state;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          state.micCalls += 1;
          return { getTracks: () => [{ stop: () => undefined }] };
        },
      },
    });
    class FakeRecognition {
      lang = '';
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        state.recognitionStarts += 1;
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    (window as unknown as { SpeechRecognition: typeof FakeRecognition }).SpeechRecognition = FakeRecognition;
  });

  await page.goto('/#/chat');
  await page.getByTestId('voice-input').click();
  await expect(page.getByTestId('voice-status')).toContainText('میکروفون باز است');
  const counts = await page.evaluate(
    () => (window as unknown as { __MIC_TEST__: { micCalls: number; recognitionStarts: number } }).__MIC_TEST__,
  );
  expect(counts.micCalls).toBe(1);
  expect(counts.recognitionStarts).toBe(1);
});

test('Google sign-in is offered when configured and explains when it is not', async ({ page }) => {
  await useStubApi(page);
  await page.route('https://chat.invalid.test/auth/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":true,"signedIn":false,"name":null,"email":null}',
    });
  });
  await page.goto('/#/chat');
  const signIn = page.getByTestId('google-signin');
  await expect(signIn).toBeVisible();
  const href = await signIn.getAttribute('href');
  expect(href).toContain('https://chat.invalid.test/auth/google?next=');
  expect(decodeURIComponent(href ?? '')).toContain('#/chat');

  await page.unroute('https://chat.invalid.test/auth/status');
  await page.route('https://chat.invalid.test/auth/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":false,"signedIn":false,"name":null,"email":null}',
    });
  });
  await page.reload();
  await page.getByTestId('google-signin').click();
  await expect(page.getByTestId('google-note')).toContainText('فعال نشده');
});

test('the doctor hologram and the voice controls are on the chat page', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  await expect(page.getByTestId('doctor-hologram')).toBeVisible();
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما');
  // The voice controls are present; whether a browser supports them is its own
  // limitation, which the page states in words rather than hiding the button.
  await expect(page.getByTestId('voice-output')).toBeVisible();
  await expect(page.getByTestId('voice-input')).toBeVisible();
  await expect(page.getByTestId('voice-status')).toBeVisible();
  await expect(page.getByTestId('chat-disclosure')).toContainText('هوش مصنوعی');
});

test('all eight clinic rooms show the same female psychologist, Noor', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  for (const room of ROOM_IDS) {
    await page.getByTestId(`chat-room-${room}`).click();
    await expect(page).toHaveURL(new RegExp(`#/chat/${room}$`));
    await expect(page.getByTestId('chat-ai-name')).toContainText('نور');
    await expect(page.getByTestId('doctor-hologram')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما');
  }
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

    await page.goto('/#/chat');
    await sendMessage(page, 'پیام آزمایشی');
    await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');

    const measured = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(measured.overflow).toBeLessThanOrEqual(1);

    await expect(page.locator('#companion-input')).toBeVisible();
    // The phone keyboard is asked for a send key, and the field is a textarea
    // so Shift+Enter can add a line.
    await expect(page.locator('#companion-input')).toHaveAttribute('enterkeyhint', 'send');
    await expect(page.getByRole('button', { name: 'ارسال' })).toBeVisible();
    await expect(page.getByTestId('companion-room')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram')).toBeVisible();
  });
}


test('an origin-only chat address is still sent to the Worker /chat endpoint', async ({ page }) => {
  // The production defect: the build held the Worker's origin, every message
  // went to `/` and the Worker answered 404 to every visitor.
  await page.addInitScript(() => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ =
      'https://chat.invalid.test';
  });
  const urls: string[] = [];
  await page.route('https://chat.invalid.test/**', async (route) => {
    const request = route.request();
    const url = request.url();
    const path = new URL(url).pathname;
    if (path === '/session' && request.method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"existing":false}',
      });
      return;
    }
    if (path === '/me/conversations' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"conversations":[]}',
      });
      return;
    }
    if (path === '/tts/status' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"configured":false,"provider":null}',
      });
      return;
    }
    if (path === '/auth/status' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true,"configured":false,"signedIn":false,"name":null,"email":null}',
      });
      return;
    }
    urls.push(url);
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  await sendMessage(page, 'یک پیام');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  expect(urls).toEqual(['https://chat.invalid.test/chat']);
});

test('a network failure is an error with a retry, and the retry leaves one question', async ({ page }) => {
  await useStubApi(page);
  let calls = 0;
  await page.route(CHAT, async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  await sendMessage(page, 'پیام ناموفق');

  await expect(page.getByTestId('companion-source')).toHaveText('خطا — پاسخ مدل دریافت نشد');
  await expect(page.getByText('ارتباط با سرویس هوش مصنوعی برقرار نشد').first()).toBeVisible();
  await expect(page.getByTestId('companion-retry')).toBeVisible();

  await page.getByTestId('companion-retry').click();
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await expect(page.getByTestId('companion-retry')).toHaveCount(0);
  expect(calls).toBe(2);
  // One question, one answer: the retry removed the duplicate user bubble.
  await expect(page.getByTestId('chat-message').filter({ hasText: 'پیام ناموفق' })).toHaveCount(1);
});

test('a refused message (422) is named plainly and has no retry', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: '{"kind":"unavailable","problem":"A message of at most 1500 characters and a language are required."}',
    });
  });

  await page.goto('/#/chat');
  await sendMessage(page, 'یک پیام خیلی بلند');

  await expect(page.getByTestId('companion-source')).toHaveText('خطا — پاسخ مدل دریافت نشد');
  await expect(page.getByText('پیام فرستاده نشد').first()).toBeVisible();
  // The same words cannot succeed on a second send, so no retry is offered.
  await expect(page.getByTestId('companion-retry')).toHaveCount(0);
});

test('two submits in the same tick send only one request', async ({ page }) => {
  await useStubApi(page);
  let calls = 0;
  await page.route(CHAT, async (route) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  await page.locator('#companion-input').fill('پیام تکراری');
  await expect(
    page.locator('#companion-input').locator('xpath=ancestor::form').locator('button[type="submit"]'),
  ).toBeEnabled();
  await page.locator('#companion-input').evaluate((el) => {
    const input = el as HTMLTextAreaElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });

  await expect(page.getByTestId('companion-pending')).toBeVisible();
  expect(calls).toBe(1);
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  expect(calls).toBe(1);
  await expect(page.getByTestId('chat-message').filter({ hasText: 'پیام تکراری' })).toHaveCount(1);
});

test('a room keeps its conversation between rooms, and a reload clears it', async ({ page }) => {
  await useStubApi(page);
  await page.route(CHAT, async (route) => {
    const sent = route.request().postDataJSON() as { room: unknown };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ kind: 'answer', text: 'پاسخ آزمایشی مدل', room: sent.room }),
    });
  });

  await page.goto('/#/chat/trauma-grief');
  await sendMessage(page, 'پیام ماندگار');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await expect(page.getByTestId('chat-message')).toHaveCount(2);

  // Another room has its own, empty conversation.
  await page.getByTestId('companion-room').getByRole('button', { name: 'زوج‌درمانی، طلاق و خانواده' }).click();
  await expect(page).toHaveURL(/#\/chat\/couples-family$/);
  await expect(page.getByTestId('chat-message')).toHaveCount(0);

  // Back in the first room, its turns are still there for this session.
  await page.getByTestId('companion-room').getByRole('button', { name: 'درمان تروما و سوگ' }).click();
  await expect(page).toHaveURL(/#\/chat\/trauma-grief$/);
  await expect(page.getByTestId('chat-message')).toHaveCount(2);
  await expect(page.getByText('پیام ماندگار')).toBeVisible();

  // Nothing is written to storage: a reload starts that room's chat again.
  await page.reload();
  await expect(page.getByTestId('chat-room-intro')).toBeVisible();
  await expect(page.getByTestId('chat-message')).toHaveCount(0);
  await expect(page.getByText('پیام ماندگار')).toHaveCount(0);
});

test('a long Persian message is sent whole and fits a 360px screen', async ({ page }) => {
  await useStubApi(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const bodies: { message: string }[] = [];
  await page.route(CHAT, async (route) => {
    bodies.push(route.request().postDataJSON() as { message: string });
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  const long = Array.from(
    { length: 24 },
    (_, index) => `جمله شماره ${index + 1} درباره خواب و خستگی این روزها`,
  ).join(' ');

  await page.goto('/#/chat/trauma-grief');
  await sendMessage(page, long);
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');

  expect(bodies).toHaveLength(1);
  expect(bodies[0].message).toBe(long);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('companion-messages')).toContainText('جمله شماره 24');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('a loading line shows while the chat page loads', async ({ page }) => {
  await useStubApi(page);
  await page.route(/\/assets\/CompanionChatPage-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });

  await page.goto('/#/chat');
  await expect(page.getByTestId('chat-loading')).toBeVisible();
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
});

test('the chat loads and answers with no console error and no failed request', async ({ page }) => {
  await useStubApi(page);
  const errors: string[] = [];
  const failed: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });
  await page.route(CHAT, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
  });

  await page.goto('/#/chat');
  await sendMessage(page, 'پیام آزمایشی');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await expect(page.getByTestId('doctor-hologram')).toBeVisible();
  expect(errors).toEqual([]);
  expect(failed).toEqual([]);
});

test('leaving the chat removes the doctor hologram from the page', async ({ page }) => {
  await useStubApi(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/chat');
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  await expect(page.getByTestId('doctor-hologram')).toBeVisible();
  const mounted = await page.getByTestId('doctor-hologram').locator('canvas').count();

  await page.getByTestId('chat-back').click();
  await expect(page).toHaveURL(/#\/rooms$/);
  await expect(page.getByTestId('rooms-experience')).toBeVisible();
  await expect(page.getByTestId('doctor-hologram')).toHaveCount(0);
  await expect(page.locator('[data-testid="doctor-hologram"] canvas')).toHaveCount(0);
  test.info().annotations.push({
    type: 'webgl',
    description: mounted > 0 ? 'the hologram canvas mounted and was removed' : 'no canvas in this environment',
  });
  expect(errors).toEqual([]);
});

test.describe('reduced motion on the chat page', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the doctor hologram is a still card and no canvas is mounted', async ({ page }) => {
    await useStubApi(page);
    await page.route(CHAT, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: answer('پاسخ آزمایشی مدل') });
    });

    await page.goto('/#/chat');
    await expect(page.getByTestId('doctor-hologram')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram-fallback')).toBeVisible();
    await expect(page.locator('[data-testid="doctor-hologram"] canvas')).toHaveCount(0);
    await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما');
    await sendMessage(page, 'پیام آزمایشی');
    await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  });
});


test('a configured server voice says the clinic voice is active and enables read-aloud', async ({ page }) => {
  await useStubApi(page);
  await page.route('https://chat.invalid.test/tts/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}',
    });
  });
  await page.addInitScript(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    try {
      Object.defineProperty(synth, 'getVoices', { value: () => [], configurable: true });
    } catch {
      // A browser that refuses the override is covered by the real voice list.
    }
  });

  await page.goto('/#/chat');
  await expect(page.getByTestId('voice-picker-server')).toContainText('صدای فارسی سرور کلینیک فعال است');
  await expect(page.getByTestId('voice-output')).toBeEnabled();
});

test('the server voice plays the answer audio, never falls back to browser speech, and ends cleanly', async ({ page }) => {
  await useStubApi(page);
  const requests: string[] = [];
  await page.route('https://chat.invalid.test/tts/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}',
    });
  });
  await page.route('https://chat.invalid.test/tts', async (route) => {
    const body = route.request().postDataJSON() as { text?: string; lang?: string };
    requests.push(body.text ?? '');
    await route.fulfill({ status: 200, contentType: 'audio/wav', body: toneWav(1) });
  });
  await page.addInitScript(() => {
    (window as unknown as { __browserSpoken: number }).__browserSpoken = 0;
    const synth = window.speechSynthesis;
    if (!synth) return;
    try {
      Object.defineProperty(synth, 'getVoices', { value: () => [], configurable: true });
      synth.speak = () => {
        (window as unknown as { __browserSpoken: number }).__browserSpoken += 1;
      };
    } catch {
      // ignore
    }
  });
  await page.route(CHAT, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: answer('**سلام**. من نور هستم.') });
  });

  await page.goto('/#/chat');
  await expect(page.getByTestId('voice-picker-server')).toBeVisible();
  await sendMessage(page, 'سلام');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await page.getByTestId('voice-output').click();
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('در حال خواندن پاسخ', { timeout: 10_000 });
  expect(requests.length).toBeGreaterThan(0);
  // The spoken text is cleaned before synthesis: markdown stars are not read.
  expect(requests[0]).toContain('سلام');
  expect(requests[0]).not.toContain('*');
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما', { timeout: 10_000 });
  const browserSpoken = await page.evaluate(
    () => (window as unknown as { __browserSpoken: number }).__browserSpoken,
  );
  expect(browserSpoken).toBe(0);
});

test('read-aloud stops at once when turned off and does not replay the answer later', async ({ page }) => {
  await useStubApi(page);
  let requests = 0;
  await page.route('https://chat.invalid.test/tts/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}',
    });
  });
  await page.route('https://chat.invalid.test/tts', async (route) => {
    requests += 1;
    await route.fulfill({ status: 200, contentType: 'audio/wav', body: toneWav(2) });
  });
  await page.route(CHAT, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: answer('جملهٔ اول برای خواندن. جملهٔ دوم هم برای خواندن است.'),
    });
  });

  await page.goto('/#/chat');
  await expect(page.getByTestId('voice-picker-server')).toBeVisible();
  await sendMessage(page, 'سلام');
  await expect(page.getByTestId('companion-source')).toHaveText('پاسخ از مدل');
  await page.getByTestId('voice-output').click();
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('در حال خواندن پاسخ', { timeout: 10_000 });
  await page.getByTestId('voice-output').click();
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما', { timeout: 5_000 });
  const afterStop = requests;
  await page.waitForTimeout(700);
  expect(requests).toBe(afterStop);
  await expect(page.getByTestId('doctor-hologram-state')).toHaveText('آماده — منتظر پیام شما');
});

test('a device with voices but no Persian voice is told so, and reads nothing in another voice', async ({ page }) => {
  await useStubApi(page);
  await page.addInitScript(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const fakeVoices = [
      { name: 'Daria', lang: 'bg-BG', default: false, localService: true, voiceURI: 'Daria' },
      { name: 'Samantha', lang: 'en-US', default: true, localService: true, voiceURI: 'Samantha' },
    ];
    try {
      Object.defineProperty(synth, 'getVoices', { value: () => fakeVoices, configurable: true });
    } catch {
      // A browser that refuses the override is covered by the real voice list.
    }
  });

  await page.goto('/#/chat');
  const hasSynth = await page.evaluate(
    () => typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined',
  );
  test.skip(!hasSynth, 'this browser has no speech synthesis');
  await expect(page.getByTestId('voice-status')).toContainText('صدای فارسی ندارد');
  await expect(page.getByTestId('voice-output')).toBeDisabled();
});
