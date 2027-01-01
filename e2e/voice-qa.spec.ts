import { expect, test, type Page } from '@playwright/test';

/*
 * The temporary voice QA panel (?qa=voice). These tests check that it is
 * hidden from normal visitors, offers every standard Persian sample, reads
 * real RMS and lip-sync timings from the server voice, and can compare with the
 * browser voice without changing the default server path.
 */

const CHAT = 'https://chat.invalid.test/chat';
const TTS_STATUS = 'https://chat.invalid.test/tts/status';
const TTS = 'https://chat.invalid.test/tts';

test.use({ storageState: { cookies: [], origins: [] } });

async function useStubApi(page: Page, configured: boolean) {
  await page.addInitScript((url) => {
    (window as unknown as { __RAVANPLUS_CHAT_API__: string }).__RAVANPLUS_CHAT_API__ = url;
  }, CHAT);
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
        body: JSON.stringify({
          ok: true,
          configured,
          provider: configured ? 'edge' : null,
          voice: configured ? 'fa-IR-DilaraNeural' : null,
        }),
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
}

function toneWav(seconds = 1.4, sampleRate = 24000): Buffer {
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
    const value = Math.round(Math.sin((2 * Math.PI * 220 * index) / sampleRate) * 6000);
    buffer.writeInt16LE(value, 44 + index * 2);
  }
  return buffer;
}

test('the voice QA panel is hidden from normal visitors', async ({ page }) => {
  await useStubApi(page, true);
  await page.goto('/#/chat');
  await expect(page.getByTestId('companion-chat-page')).toBeVisible();
  await expect(page.getByTestId('voice-qa-panel')).toHaveCount(0);
});

test('the voice QA panel plays server samples and records real RMS, lip motion and timings', async ({ page }) => {
  await useStubApi(page, true);
  let requests = 0;
  await page.route(TTS, async (route) => {
    requests += 1;
    await route.fulfill({ status: 200, contentType: 'audio/wav', body: toneWav() });
  });
  await page.route(TTS_STATUS, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}',
    });
  });

  await page.goto('/?qa=voice#/chat');
  const panel = page.getByTestId('voice-qa-panel');
  await expect(panel).toBeVisible();
  for (const id of ['short', 'long', 'numbers', 'dates', 'mixed']) {
    await expect(page.getByTestId(`qa-sample-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId('qa-sample-mixed')).toContainText('breathing');
  await expect(page.getByTestId('qa-sample-numbers')).toContainText('۱۴۰۳');

  await page.getByTestId('qa-play-server-short').click();
  await expect(page.getByTestId('qa-speaking')).toContainText('در حال پخش', { timeout: 10_000 });
  // Real RMS from the decoded audio analyser must become non-zero.
  await expect
    .poll(async () => {
      const text = (await page.getByTestId('qa-rms').textContent()) ?? '';
      return Number.parseFloat(text);
    }, { timeout: 8_000 })
    .toBeGreaterThan(0.005);
  await expect(page.getByTestId('qa-start-latency')).toHaveText(/\d+ ms/, { timeout: 8_000 });
  await expect(page.getByTestId('qa-lip-latency')).toHaveText(/\d+ ms/, { timeout: 8_000 });
  await expect(page.getByTestId('qa-start-time')).toHaveText(/^\+\d+ ms$/);
  await expect(page.getByTestId('qa-mouth-active')).toHaveText('در حال حرکت', { timeout: 8_000 });
  await expect(page.getByTestId('qa-viseme')).not.toHaveText('بسته (rest)');

  await expect(page.getByTestId('qa-end-reason')).toHaveText('پایان طبیعی', { timeout: 10_000 });
  await expect(page.getByTestId('qa-end-time')).toHaveText(/^\+\d+ ms$/);
  await expect(page.getByTestId('qa-history')).toContainText('جملهٔ کوتاه');
  const peak = Number.parseFloat((await page.getByTestId('qa-peak-rms').textContent()) ?? '0');
  expect(peak).toBeGreaterThan(0.005);

  // Browser comparison uses SpeechSynthesis, not the server endpoint.
  const beforeBrowser = requests;
  await page.getByTestId('qa-play-browser-short').click();
  await expect(page.getByTestId('qa-engine')).toContainText('مرورگر', { timeout: 8_000 });
  expect(requests).toBe(beforeBrowser);
  await page.getByTestId('qa-stop').click();
  await expect(page.getByTestId('qa-engine')).toContainText('مرورگر');

  await page.getByTestId('voice-qa-close').click();
  await expect(page.getByTestId('voice-qa-panel')).toHaveCount(0);
});
