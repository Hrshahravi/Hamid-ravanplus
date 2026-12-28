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
    await page.waitForFunction(
      () => Boolean((window as unknown as { __RAVANPLUS_CLINIC__?: unknown }).__RAVANPLUS_CLINIC__),
      undefined,
      { timeout: 30000 },
    );
    // Take the picture first, then insist it is the scene and not its fallback.
    await shootScene(page, '00-corridor-lobby');
    await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);

    const setPose = async (pose: { x: number; z: number; yaw: number; pitch: number }) => {
      await page.evaluate((next) => {
        (
          window as unknown as {
            __RAVANPLUS_CLINIC__: {
              setPose: (p: { x: number; z: number; yaw: number; pitch: number }) => void;
            };
          }
        ).__RAVANPLUS_CLINIC__.setPose(next);
      }, pose);
    };
    const visitRoom = async (id: string) => {
      const ok = await page.evaluate((roomId) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { visitRoom: (id: string) => boolean } }).__RAVANPLUS_CLINIC__;
        return hook ? hook.visitRoom(roomId) : false;
      }, id);
      notes.push(`visit ${id}: ${ok}`);
    };

    // Walk the corridor itself at four positions — the same route the player walks.
    const corridorStops = [
      { x: 0, z: 12.2, yaw: 0, pitch: 0 },
      { x: 0, z: 4.2, yaw: 0, pitch: 0 },
      { x: 0, z: -4.4, yaw: 0, pitch: 0 },
      { x: 0, z: -12.8, yaw: 0, pitch: -0.02 },
    ];
    for (let stop = 0; stop < corridorStops.length; stop += 1) {
      await setPose(corridorStops[stop]);
      await page.waitForTimeout(2600);
      await shootScene(page, `0${stop + 1}-corridor-stop-${stop + 1}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
    }

    for (const id of ROOM_IDS) {
      await visitRoom(id);
      await expect(page.getByTestId('rooms-active')).toBeVisible();
      await page.waitForTimeout(2800);
      await shootScene(page, `room-${id}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
    }

    // The child room large, so the people in it can actually be judged.
    await page.setViewportSize({ width: 900, height: 1200 });
    await page.waitForTimeout(1200);
    await visitRoom('child-adolescent');
    await page.waitForTimeout(3600);
    await shootScene(page, 'close-child-adolescent');

    // A desktop view of every room, to judge the composition wide and see the
    // same Noor integrated in all eight clinic interiors.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(1200);
    for (const id of ROOM_IDS) {
      await visitRoom(id);
      await page.waitForTimeout(2300);
      await shootScene(page, `desktop-${id}`);
      await expect(page.getByTestId('rooms-3d-fallback')).toHaveCount(0);
    }
  } finally {
    fs.writeFileSync(path.join(OUT, 'notes.txt'), `${notes.join('\n')}\n`);
  }
});
