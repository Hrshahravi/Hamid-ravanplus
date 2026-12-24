import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * The clinic as it actually renders, saved as images so the result can be looked
 * at instead of assumed. Run by .github/workflows/visual-review.yml, which
 * builds this branch, serves it and publishes the pictures on a branch of their
 * own: no screenshot is committed by hand and none is faked.
 *
 * A page that fell back to the room list is a failure here, not a picture: the
 * fallback is asserted away before every shot.
 */

const OUT = 'visual-review';

/*
 * The pictures belong to the visual-review workflow, which renders them and
 * publishes them on a branch of their own. The browser E2E job runs every other
 * spec, so this one is skipped there unless the workflow asks for it: rendering
 * fourteen software-rendered views twice made the deploy gate wait seven extra
 * minutes for pictures it does not use.
 */
const RENDER_SHOTS = Boolean(process.env.VISUAL_REVIEW);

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
 * A page screenshot only ever shows what the viewport happens to contain: after
 * a room is chosen the page scrolls the room's own panel into view, so the shot
 * caught the bottom slice of the canvas and the review was judging a cropped
 * picture. These helpers shoot the scene element itself, which scrolls it into
 * view and clips to it, so every picture is the whole view.
 */
async function shootScene(page: Page, name: string): Promise<void> {
  const scene = page.getByTestId('clinic-scene');
  await scene.scrollIntoViewIfNeeded();
  await scene.screenshot({ path: path.join(OUT, `${name}.png`) });
}

test('the corridor and the eight rooms, as they render', async ({ page }) => {
  test.skip(!RENDER_SHOTS, 'the visual-review workflow renders these pictures');
  // Fourteen software-rendered views of the clinic: the last one needs a turn of
  // the queue too, so the budget is the run, not a single picture.
  test.setTimeout(900_000);
  fs.mkdirSync(OUT, { recursive: true });
  const notes: string[] = [];
  page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console: ${message.text()}`);
  });

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();
    await expect(page.getByTestId('clinic-scene')).toBeVisible();
    // A software renderer needs a moment to compile the first frame.
    await page.waitForTimeout(6000);

    notes.push(`canvases: ${await page.locator('canvas').count()}`);
    // Take the picture first, then insist it is the scene and not its fallback.
    await shootScene(page, '00-corridor-lobby');
    await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);

    // Every stop of the corridor, not only the one the page opens on.
    for (let stop = 1; stop <= 4; stop += 1) {
      await page.getByTestId('corridor-next').click();
      await page.waitForTimeout(2600);
      await shootScene(page, `0${stop}-corridor-stop-${stop}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
    }

    for (const id of ROOM_IDS) {
      await page.getByTestId(`room-${id}`).click();
      await expect(page.getByTestId('rooms-active')).toBeVisible();
      await page.waitForTimeout(2800);
      await shootScene(page, `room-${id}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
      await page.getByTestId('rooms-back').click();
      await expect(page.getByTestId('rooms-active')).toHaveCount(0);
    }

    // The child room large, so the people in it can actually be judged.
    await page.setViewportSize({ width: 900, height: 1200 });
    await page.waitForTimeout(1200);
    await page.getByTestId('room-child-adolescent').click();
    await page.waitForTimeout(3600);
    await shootScene(page, 'close-child-adolescent');
    await page.getByTestId('rooms-back').click();

    // A desktop view of every room, to judge the composition wide and see the
    // same Noor integrated in all eight clinic interiors.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(1200);
    for (const id of ROOM_IDS) {
      await page.getByTestId(`room-${id}`).click();
      await expect(page.getByTestId('rooms-active')).toBeVisible();
      await page.waitForTimeout(2300);
      await shootScene(page, `desktop-${id}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
      await page.getByTestId('rooms-back').click();
      await expect(page.getByTestId('rooms-active')).toHaveCount(0);
    }
  } finally {
    fs.writeFileSync(path.join(OUT, 'notes.txt'), `${notes.join('\n')}\n`);
  }
});
