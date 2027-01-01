import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * The companion's page and the doctor hologram as they actually render, saved
 * as pictures by the visual-review workflow.
 *
 * This build has no chat API address, so the answer in these pictures comes
 * from the local engine and is labelled as the local engine on the page: none of
 * these pictures is evidence about the model. What they show is the page layout,
 * the room header, the room introduction and the 3D Noor herself — including
 * her face at close range and her full figure through the `?noor=face` and
 * `?noor=full` inspection framings of the same live stage.
 */

const OUT = 'visual-review';
const RENDER_SHOTS = Boolean(process.env.VISUAL_REVIEW);

/*
 * The product opens in Persian when no choice is stored; the English labels
 * the other suites store would have turned this page's Persian answer label
 * into an English one. The state is cleared so the pictures show the Persian
 * page a visitor sees first.
 */
test.use({ storageState: { cookies: [], origins: [] }, deviceScaleFactor: 2 });

async function waitForHighQuality(page: Page): Promise<void> {
  // Let the model settle (the CC0 humanforge Noor is a single rig; the older
  // Rocketbox fallback progresses to its HD maps) before the picture is taken.
  await page
    .waitForFunction(
      () => {
        const level = (window as unknown as { __RAVANPLUS_NOOR__?: { level?: string } }).__RAVANPLUS_NOOR__?.level;
        return level === 'hf' || level === 'hd';
      },
      undefined,
      { timeout: 20_000 },
    )
    .catch(() => undefined);
}

async function shootAvatar(page: Page, testId: string, file: string): Promise<void> {
  const stage = page.getByTestId(testId);
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('data-avatar-ready', 'true', { timeout: 30_000 });
  await waitForHighQuality(page);
  await page.waitForTimeout(1500);
  await stage.screenshot({ path: path.join(OUT, file) });
}

async function hideStickyChrome(page: Page): Promise<void> {
  // On desktop the app's sticky top bar covers the top of an element
  // screenshot after Playwright scrolls it into view; hide it for the studio
  // crop only (the page screenshots keep the real chrome).
  await page.addStyleTag({ content: 'header { visibility: hidden !important; }' });
}

test('screenshot the chat page and the doctor hologram', async ({ page }) => {
  test.skip(!RENDER_SHOTS, 'the visual-review workflow renders these pictures');
  test.setTimeout(600_000);
  fs.mkdirSync(OUT, { recursive: true });
  const notes: string[] = [];
  page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console: ${message.text()}`);
  });
  // A current phone is a 2x (or 3x) display; the whole study renders at a 2x
  // device scale so the face close-up is judged on real detail.

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram-state')).toBeVisible();
    // The shared rig is lazy-loaded just after the page's first paint.
    await expect(page.getByTestId('doctor-hologram')).toHaveAttribute('data-avatar-ready', 'true', {
      timeout: 30_000,
    });
    // A software renderer needs a moment to compile the first frame.
    await page.waitForTimeout(2000);

    notes.push(`canvases: ${await page.locator('canvas').count()}`);
    notes.push(
      `hologram: ${
        (await page.getByTestId('doctor-hologram').locator('canvas').count()) > 0
          ? 'canvas mounted'
          : 'still card'
      }`,
    );

    const hologram = page.getByTestId('doctor-hologram');
    await hologram.scrollIntoViewIfNeeded();
    await waitForHighQuality(page);
    await page.waitForTimeout(600);
    await hologram.screenshot({ path: path.join(OUT, 'chat-hologram-mobile-390.png') });
    // A second picture a moment later shows the figure is not a still image.
    await page.waitForTimeout(900);
    await hologram.screenshot({ path: path.join(OUT, 'chat-hologram-mobile-390-b.png') });
    await page.screenshot({ path: path.join(OUT, 'chat-mobile-390.png'), fullPage: true });

    // The same live stage in its close face and full-body framings.
    await page.goto('/?noor=face#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await shootAvatar(page, 'doctor-hologram', 'chat-face-mobile-390.png');

    await page.goto('/?noor=full#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await shootAvatar(page, 'doctor-hologram', 'chat-full-mobile-390.png');

    // The consultation page uses the same Noor and the same clinic stage.
    await page.goto('/#/consult');
    await shootAvatar(page, 'consult-avatar', 'chat-consult-mobile-390.png');

    // One answer, labelled as the local engine: no model is claimed here.
    await page.goto('/#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.locator('#companion-input').fill('امشب خوابم نمی‌برد و ذهنم آرام نیست.');
    await page.locator('#companion-input').press('Enter');
    await expect(page.getByTestId('companion-source')).toHaveText('موتور محلی — هوش مصنوعی متصل نیست');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, 'chat-answer-local-mobile-390.png'), fullPage: true });

    // One room's own page, with its consultant and its room introduction.
    await page.goto('/#/chat/trauma-grief');
    await expect(page.getByTestId('chat-room-title')).toHaveText('درمان تروما و سوگ');
    await expect(page.getByTestId('chat-room-intro')).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(OUT, 'chat-room-trauma-grief-390.png'), fullPage: true });

    // A desktop view, to judge the composition wide.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram')).toHaveAttribute('data-avatar-ready', 'true', {
      timeout: 30_000,
    });
    await waitForHighQuality(page);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, 'chat-desktop-1440.png'), fullPage: true });
    await hideStickyChrome(page);
    await page.getByTestId('doctor-hologram').screenshot({
      path: path.join(OUT, 'chat-hologram-desktop-1440.png'),
    });

    await page.goto('/?noor=face#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await hideStickyChrome(page);
    await shootAvatar(page, 'doctor-hologram', 'chat-face-desktop-1440.png');

    await page.goto('/?noor=full#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await hideStickyChrome(page);
    await shootAvatar(page, 'doctor-hologram', 'chat-full-desktop-1440.png');

    await page.goto('/#/consult');
    await hideStickyChrome(page);
    await shootAvatar(page, 'consult-avatar', 'chat-consult-desktop-1440.png');
  } finally {
    fs.writeFileSync(path.join(OUT, 'chat-notes.txt'), `${notes.join('\n')}\n`);
  }
});
