import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * شبکه همدلی — the Hamdeli Network, as it actually renders in Persian (fa-IR, RTL).
 *
 * It is photographed on its own: the clinic is never used as evidence of social
 * media quality, and nothing here touches the rooms. The pictures are published
 * by the visual-review workflow on a branch of their own, so they can be looked
 * at rather than assumed.
 *
 * The module is the MINDVERSE UI/UX transferred from
 * pedrammokarrami/Hamid-ravanplus-social (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c),
 * now fully Persian and right to left: its arrival portal, floating spatial
 * navigation, four destinations, profile drawer, Connect, Clubs, Meditate,
 * Academy & Care, Wellness vault and the crisis sanctuary modal.
 *
 * Inside the module, every click runs in the page through the control's own
 * handler: on the software renderer CI uses, the meditation world's frames
 * starve Playwright's pointer checks, so a usual click can wait for minutes.
 */

const OUT = 'visual-review/social';

const VIEWPORTS = [
  { name: 'iphone-390', width: 390, height: 844 },
  { name: 'iphone-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

// Each destination: the module's Persian label and the file name it is saved as.
// Meditate is last so the drawer is opened over its 3D world; the universe is
// photographed at the start of every viewport, before this loop.
const DESTINATIONS = [
  { label: 'گفت‌وگو', file: 'connect', exact: false },
  { label: 'انجمن‌ها', file: 'clubs', exact: true },
  { label: 'مراقبه', file: 'meditate', exact: false },
] as const;

async function openModule(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
}

/** Clicks a button by its raised label (aria-label), inside the page. */
function clickLabelled(
  page: import('@playwright/test').Page,
  prefix: string,
): Promise<boolean> {
  return page.evaluate((wanted) => {
    const button = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.hamdeli-embed button[aria-label]'),
    ).find((b) => (b.getAttribute('aria-label') ?? '').startsWith(wanted));
    button?.click();
    return Boolean(button);
  }, prefix);
}

/** Clicks the first button in the module whose text contains (or is) the words. */
function clickWords(
  page: import('@playwright/test').Page,
  words: string,
  exact = false,
): Promise<boolean> {
  return page.evaluate(
    ({ wanted, exactMatch }) => {
      const button = Array.from(
        document.querySelectorAll<HTMLButtonElement>('.hamdeli-embed button'),
      ).find((b) => {
        const label = (b.textContent ?? '').replace(/\s+/g, ' ').trim();
        return exactMatch ? label === wanted : label.includes(wanted);
      });
      button?.click();
      return Boolean(button);
    },
    { wanted: words, exactMatch: exact },
  );
}

/** Moves inside the module through its own dock (phones) or primary nav. */
function goTo(
  page: import('@playwright/test').Page,
  label: string,
  exact: boolean,
): Promise<boolean> {
  return page.evaluate(
    ({ wanted, exactMatch }) => {
      const dock = document.querySelector<HTMLElement>('nav.hamdeli-mobile-dock');
      const dockVisible = Boolean(dock && getComputedStyle(dock).display !== 'none');
      const scope = dockVisible
        ? dock
        : document.querySelector<HTMLElement>('nav[aria-label="اصلی"]');
      const button = Array.from(scope?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
        (b) => {
          const text = (b.textContent ?? '').replace(/\s+/g, ' ').trim();
          return exactMatch ? text === wanted : text.includes(wanted);
        },
      );
      button?.click();
      return Boolean(button);
    },
    { wanted: label, exactMatch: exact },
  );
}

test('the Hamdeli Network, as it renders in Persian', async ({ page }) => {
  test.skip(!process.env.VISUAL_REVIEW, 'the visual-review workflow renders these pictures');
  test.setTimeout(1_800_000);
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
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(OUT, `arrival-${viewport.name}.png`) });
        await clickWords(page, 'ورود به MINDVERSE');
      }
      await expect(page.getByTestId('mindverse-shell')).toBeVisible();
      await page.waitForTimeout(700);

      // The floating header and the Persian universe it opens on.
      await page
        .locator('header.hamdeli-top-nav')
        .screenshot({ path: path.join(OUT, `header-${viewport.name}.png`) });
      await page.screenshot({ path: path.join(OUT, `universe-${viewport.name}.png`) });

      // Every destination of the module, photographed as it renders.
      for (const destination of DESTINATIONS) {
        await goTo(page, destination.label, destination.exact);
        if (destination.file === 'meditate') {
          await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();
          await page.waitForTimeout(1500);
        } else {
          await page.waitForTimeout(700);
        }
        await page.screenshot({
          path: path.join(OUT, `${destination.file}-${viewport.name}.png`),
        });
      }

      // The Persian soundscape & cadence drawer over the 3D world.
      await clickLabelled(page, 'باز کردن کشوی صدای مراقبه و تنظیمات');
      const drawer = page.getByRole('dialog', { name: 'صدا و آهنگ تنفس پناهگاه' });
      await expect(drawer).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(OUT, `drawer-${viewport.name}.png`) });
      await page.keyboard.press('Escape');

      // Back to the universe, then the profile drawer, Academy and Wellness.
      await goTo(page, 'جهان', true);
      await page.waitForTimeout(600);
      await clickLabelled(page, 'پروفایل و تنظیمات');
      await expect(page.getByRole('dialog', { name: 'پناهگاه شخصی' })).toBeVisible({
        timeout: 20_000,
      });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `profile-${viewport.name}.png`) });

      await clickWords(page, 'آکادمی روان‌شناسی و مراقبت');
      await expect(
        page.getByRole('heading', { name: 'آموزش و راهنمایی مبتنی بر شواهد' }),
      ).toBeVisible();
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `academy-${viewport.name}.png`) });

      await clickLabelled(page, 'پروفایل و تنظیمات');
      await page.waitForTimeout(500);
      await clickWords(page, 'خزانهٔ سلامت خصوصی');
      await expect(page.getByRole('heading', { name: 'خزانهٔ سلامت شخصی' })).toBeVisible();
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `wellness-${viewport.name}.png`) });

      // Back to the universe, so every viewport ends where it began.
      await goTo(page, 'جهان', true);
      await page.waitForTimeout(500);

      const measurement = await page.evaluate(() => {
        const embed = document.querySelector('.hamdeli-embed');
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          direction: embed ? getComputedStyle(embed).direction : null,
          lang: embed?.getAttribute('lang'),
          font: embed ? getComputedStyle(embed).fontFamily : null,
          brokenImages: Array.from(
            document.querySelectorAll<HTMLImageElement>('.hamdeli-embed img'),
          )
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute('src') ?? ''),
        };
      });
      notes.push(
        `${viewport.name}: overflow=${measurement.overflow} dir=${measurement.direction} lang=${measurement.lang} font=${measurement.font} broken=${JSON.stringify(measurement.brokenImages)}`,
      );
    }
  } finally {
    fs.writeFileSync(path.join(OUT, 'notes.txt'), `${notes.join('\n')}\n`);
  }
});
