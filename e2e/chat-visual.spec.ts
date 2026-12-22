import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * The companion's page and the doctor hologram as they actually render, saved
 * as pictures by the visual-review workflow.
 *
 * This build has no chat API address, so the answer in these pictures comes
 * from the local engine and is labelled as the local engine on the page: none of
 * these pictures is evidence about the model. What they show is the page layout,
 * the room header, the room introduction and the 3D doctor itself.
 */

const OUT = 'visual-review';
const RENDER_SHOTS = Boolean(process.env.VISUAL_REVIEW);

/*
 * The product opens in Persian when no choice is stored; the English labels
 * the other suites store would have turned this page's Persian answer label
 * into an English one. The state is cleared so the pictures show the Persian
 * page a visitor sees first.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test('screenshot the chat page and the doctor hologram', async ({ page }) => {
  test.skip(!RENDER_SHOTS, 'the visual-review workflow renders these pictures');
  test.setTimeout(300_000);
  fs.mkdirSync(OUT, { recursive: true });
  const notes: string[] = [];
  page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console: ${message.text()}`);
  });

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/chat');
    await expect(page.getByTestId('companion-chat-page')).toBeVisible();
    await expect(page.getByTestId('doctor-hologram-state')).toBeVisible();
    // The shared 13 MB rig is lazy-loaded just after the page's first paint.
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
    await hologram.screenshot({ path: path.join(OUT, 'chat-hologram-mobile-390.png') });
    // A second picture a moment later shows the figure is not a still image.
    await page.waitForTimeout(900);
    await hologram.screenshot({ path: path.join(OUT, 'chat-hologram-mobile-390-b.png') });
    await page.screenshot({ path: path.join(OUT, 'chat-mobile-390.png'), fullPage: true });

    // One answer, labelled as the local engine: no model is claimed here.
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
    await page.waitForTimeout(2000);
    await page.getByTestId('doctor-hologram').screenshot({
      path: path.join(OUT, 'chat-hologram-desktop-1440.png'),
    });
    await page.screenshot({ path: path.join(OUT, 'chat-desktop-1440.png'), fullPage: true });
  } finally {
    fs.writeFileSync(path.join(OUT, 'chat-notes.txt'), `${notes.join('\n')}\n`);
  }
});
