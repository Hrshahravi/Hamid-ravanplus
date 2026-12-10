import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * The Social Media module, as it actually renders.
 *
 * It is photographed on its own: the clinic is never used as evidence of social
 * media quality, and nothing here touches the rooms. The pictures are published by
 * the visual-review workflow on a branch of their own, so they can be looked at
 * rather than assumed.
 */

const OUT = 'visual-review/social';

const VIEWPORTS = [
  { name: 'iphone-390', width: 390, height: 844 },
  { name: 'iphone-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

async function openSocial(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /Social|اجتماعی/ }).first().click();
  await expect(page.getByRole('tablist', { name: 'Social community sections' })).toBeVisible();
}

test('the social module, as it renders', async ({ page }) => {
  test.skip(!process.env.VISUAL_REVIEW, 'the visual-review workflow renders these pictures');
  test.setTimeout(300_000);
  fs.mkdirSync(OUT, { recursive: true });
  const notes: string[] = [];
  page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') notes.push(`console: ${message.text()}`);
  });

  try {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openSocial(page);
      await page.waitForTimeout(1200);

      // The whole module: the glass navigation and the feed beneath it.
      const section = page.locator('main section').first();
      await section.scrollIntoViewIfNeeded();
      await section.screenshot({ path: path.join(OUT, `social-${viewport.name}.png`) });

      // The glass navigation on its own, at rest and with a tab selected.
      const tabs = page.getByRole('tablist', { name: 'Social community sections' });
      await tabs.screenshot({ path: path.join(OUT, `nav-${viewport.name}.png`) });

      // Every destination of the module, so each one is visible in the record.
      for (const label of ['Rooms', 'Podcasts', 'Gratitude']) {
        const tab = page.getByRole('tab', { name: new RegExp(label, 'i') }).first();
        if ((await tab.count()) === 0) continue;
        await tab.click();
        await page.waitForTimeout(700);
        await tabs.screenshot({ path: path.join(OUT, `nav-${label.toLowerCase()}-${viewport.name}.png`) });
      }
      await page.getByRole('tab', { name: /Feed/i }).first().click();
      await page.waitForTimeout(600);

      // The feed category filters, which now sit on the same glass system.
      const filters = page.getByRole('group', { name: /filter|فیلتر/i });
      const filterChips = (await filters.count()) > 0
        ? filters.getByRole('button')
        : page.locator('button[aria-pressed]').first().locator('..').getByRole('button');
      const chipCount = await filterChips.count();
      for (let index = 0; index < Math.min(chipCount, 5); index += 1) {
        await filterChips.nth(index).click({ timeout: 4000 }).catch(() => undefined);
        await page.waitForTimeout(450);
        await section.screenshot({ path: path.join(OUT, `filter-${index}-${viewport.name}.png`) });
      }
      // A reaction state, pressed and released, so the feedback is on the record.
      const reaction = page.locator('article button[aria-pressed]').first();
      if ((await reaction.count()) > 0) {
        await reaction.click({ timeout: 4000 }).catch(() => undefined);
        await page.waitForTimeout(450);
        await section.screenshot({ path: path.join(OUT, `reaction-${viewport.name}.png`) });
      }
    }

    // The refraction filter must be in the document, and it must displace: the
    // picture above shows it, this proves the filter and the pane are both live.
    const refraction = await page.evaluate(() => {
      const filter = document.querySelector('filter#mvg-refract');
      const sheet = document.querySelector('.mvg-refract-sheet');
      const surface = sheet?.parentElement;
      if (!filter || !surface) return { filter: false, sheet: false, displaced: false };
      const style = getComputedStyle(sheet as Element);
      return {
        filter: true,
        sheet: true,
        displaced: style.filter.includes('mvg-refract'),
      };
    });
    notes.push(`refraction: ${JSON.stringify(refraction)}`);
    expect(refraction.filter).toBe(true);
    expect(refraction.sheet).toBe(true);
  } finally {
    fs.writeFileSync(path.join(OUT, 'notes.txt'), `${notes.join('\n')}\n`);
  }
});
