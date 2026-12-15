import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * شبکه همدلی — the Hamdeli Network, as it actually renders.
 *
 * It is photographed on its own: the clinic is never used as evidence of social
 * media quality, and nothing here touches the rooms. The pictures are published
 * by the visual-review workflow on a branch of their own, so they can be looked
 * at rather than assumed.
 *
 * The module is the MINDVERSE UI/UX transferred from
 * pedrammokarrami/Hamid-ravanplus-social (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c):
 * its arrival portal, floating spatial navigation, four destinations, profile
 * drawer, Connect (people, conversations, full-screen chat), Clubs (levels 1–3),
 * Meditate (3D world, HUD, audio drawer), Academy & Care, Wellness vault,
 * Settings and the crisis sanctuary modal.
 */

const OUT = 'visual-review/social';

const VIEWPORTS = [
  { name: 'iphone-390', width: 390, height: 844 },
  { name: 'iphone-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

const DESTINATIONS = ['Connect', 'Clubs', 'Meditate', 'Universe'] as const;
type Destination = (typeof DESTINATIONS)[number];

async function openModule(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
}

/**
 * Clicks through the button's own handler: on the software renderer CI uses, the
 * meditation world's frames starve the pointer checks a normal click waits for.
 */
function tap(locator: import('@playwright/test').Locator) {
  return locator.evaluate((element) => (element as HTMLElement).click());
}

/** Moves inside the module through its own dock (phones) or primary nav. */
async function goTo(
  page: import('@playwright/test').Page,
  destination: Destination,
): Promise<void> {
  const dock = page.locator('nav.hamdeli-mobile-dock');
  if (await dock.isVisible()) {
    await tap(dock.getByRole('button', { name: destination, exact: true }));
    return;
  }
  await tap(
    page
      .locator('nav[aria-label="Primary"]')
      .getByRole('button', { name: destination })
      .first(),
  );
}

test('the Hamdeli Network, as it renders', async ({ page }) => {
  test.skip(!process.env.VISUAL_REVIEW, 'the visual-review workflow renders these pictures');
  test.setTimeout(600_000);
  fs.mkdirSync(OUT, { recursive: true });
  const notes: string[] = [];
  page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) notes.push(`${response.status()} ${response.url()}`);
  });

  try {
    await openModule(page);

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      // The arrival portal only shows on the first visit; the arrival is saved.
      const portal = page.getByTestId('arrival-portal');
      if ((await portal.count()) > 0) {
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(OUT, `arrival-${viewport.name}.png`) });
        await page.getByRole('button', { name: 'Enter MINDVERSE' }).click();
      }
      await expect(page.getByTestId('mindverse-shell')).toBeVisible();
      await page.waitForTimeout(900);

      // The floating header and the universe it opens on.
      await page
        .locator('header.hamdeli-top-nav')
        .screenshot({ path: path.join(OUT, `header-${viewport.name}.png`) });
      await page.screenshot({ path: path.join(OUT, `universe-${viewport.name}.png`) });

      // Every destination of the module, photographed as it renders.
      for (const destination of DESTINATIONS) {
        await goTo(page, destination);
        if (destination === 'Meditate') {
          await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();
          await page.waitForTimeout(1800);
        } else {
          await page.waitForTimeout(900);
        }
        await page.screenshot({
          path: path.join(OUT, `${destination.toLowerCase()}-${viewport.name}.png`),
        });
      }

      // The meditation soundscape and cadence drawer over the 3D world.
      await tap(
        page.getByRole('button', { name: 'Open meditation soundscape and settings drawer' }),
      );
      const drawer = page.getByRole('dialog', { name: 'Sanctuary Audio & Cadence' });
      await expect(drawer).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `drawer-${viewport.name}.png`) });
      await page.keyboard.press('Escape');

      // Back to the universe, so every viewport ends where it began.
      await goTo(page, 'Universe');
      await page.waitForTimeout(500);

      const measurement = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        brokenImages: Array.from(document.querySelectorAll<HTMLImageElement>('.hamdeli-embed img'))
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src') ?? ''),
      }));
      notes.push(
        `${viewport.name}: overflow=${measurement.overflow} broken=${JSON.stringify(measurement.brokenImages)}`,
      );
    }
  } finally {
    fs.writeFileSync(path.join(OUT, 'notes.txt'), `${notes.join('\n')}\n`);
  }
});
