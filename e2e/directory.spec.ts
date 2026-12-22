import { expect, test, type Page } from '@playwright/test';

/*
 * The therapist directory, tested as a visitor meets it.
 *
 * The list is built from the clinic's own page, so the checks here are about the
 * behaviour around that data: one colleague leads it, a filter is offered only
 * when it can answer, a search that matches nobody explains itself, the profile
 * behaves like a dialog for a keyboard, and a request never leaves a real name or
 * phone number in the browser's storage.
 */

const DIRECTORY = '[data-testid="therapist-directory"]';
const STORE = 'ravanplus.support.requests.v1';

/* The cards themselves: a card holds its own specialities in a list. */
const cards = (page: Page) => page.getByTestId('therapist-list').locator(':scope > li');

async function openDirectory(page: Page): Promise<void> {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('button', { name: 'Pathways', exact: true })
    .click();
  await expect(page.getByTestId('therapist-directory')).toBeVisible();
}

async function openFirstProfile(page: Page): Promise<void> {
  await cards(page).first().getByRole('button', { name: /View profile/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('the list leads with the clinic’s chosen colleague and offers only useful filters', async ({
  page,
}) => {
  await openDirectory(page);

  await expect(cards(page)).toHaveCount(44);
  await expect(cards(page).first()).toContainText('منیره حاتمی');
  await expect(cards(page).first()).toContainText('Featured');

  // The source states online consultation for the centre, not per colleague, so
  // an Online chip would always answer with an empty list.
  const directory = page.locator(DIRECTORY);
  await expect(directory.getByRole('button', { name: 'Online', exact: true })).toHaveCount(0);
  await expect(directory.getByText(/the online filter appears once/i)).toBeVisible();

  // The method filter that is offered still narrows the list.
  await directory.getByRole('button', { name: 'In person', exact: true }).click();
  await expect(cards(page)).toHaveCount(44);
});

test('the speciality row shows its first rows and then the rest on request', async ({ page }) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  const before = await directory.locator('button[aria-pressed]').count();
  await directory.getByRole('button', { name: /more specialities$/ }).click();
  const opened = await directory.locator('button[aria-pressed]').count();
  expect(opened).toBeGreaterThan(before);

  await directory.getByRole('button', { name: 'Show fewer', exact: true }).click();
  await expect(directory.locator('button[aria-pressed]')).toHaveCount(before);
});

test('the speciality row offers each specialty once, and each chip finds its colleagues', async ({
  page,
}) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  // Every chip reads differently: «سایکوآنکولوژی» used to be printed twice, with
  // and without a zero-width joiner, and one specialty was split over two chips.
  const readChips = () =>
    directory.locator('button[aria-pressed]').evaluateAll((nodes) =>
      nodes
        .map((node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? '')
        .filter(
          (text) =>
            text.length > 0 &&
            !text.startsWith('All ') &&
            text !== 'In person' &&
            !/\(\d+\)$/.test(text),
        ),
    );
  const firstRow = await readChips();
  expect(new Set(firstRow).size).toBe(firstRow.length);
  expect(firstRow).toHaveLength(8);

  await directory.getByRole('button', { name: /more specialities$/ }).click();
  const opened = await readChips();
  // 17 canonical filters for the therapists, each offered once, down from the
  // 32 different phrases the records are written in.
  expect(opened).toHaveLength(17);
  expect(new Set(opened).size).toBe(17);

  // The one psycho-oncology chip finds every colleague who wrote it, both
  // spellings and the one added to منیره حاتمی.
  await directory.getByRole('button', { name: 'Psycho-oncology', exact: true }).click();
  await expect(cards(page)).toHaveCount(4);
  for (const name of ['مجتبی دهقان', 'عصمت شجری', 'مریم دانا', 'منیره حاتمی']) {
    await expect(page.getByTestId('therapist-list')).toContainText(name);
  }

  // A specialty still narrows the list to its own colleagues.
  await directory.getByRole('button', { name: 'Clinical counselling', exact: true }).click();
  const clinical = await cards(page).count();
  expect(clinical).toBeGreaterThan(10);
  await expect(page.getByTestId('therapist-list')).not.toContainText('منیره حاتمی');
});

test('منیره حاتمی is found under each of her four areas', async ({ page }) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);
  await directory.getByRole('button', { name: /more specialities$/ }).click();

  for (const label of [
    'Grief & loss',
    'Individual counselling & psychotherapy',
    'Psycho-oncology',
    'Anxiety & stress',
  ]) {
    await directory.getByRole('button', { name: label, exact: true }).click();
    await expect(cards(page).first(), label).toContainText('منیره حاتمی');
    // The filters still work together: the method filter narrows the same list.
    await directory.getByRole('button', { name: 'In person', exact: true }).click();
    await expect(cards(page).first(), label).toContainText('منیره حاتمی');
    await directory.getByRole('button', { name: 'All methods', exact: true }).click();
  }

  // Her card leads with the featured presentation and a summary of her areas.
  const lead = cards(page).first();
  await expect(lead).toContainText('Featured');
  for (const area of [
    'Individual counselling & psychotherapy',
    'Child & adolescent',
    'Psycho-oncology',
    'Grief & loss',
    'Anxiety & stress',
  ]) {
    await expect(lead).toContainText(area);
  }
});

test('her profile shows all five of her areas and still carries the clinic’s verification', async ({
  page,
}) => {
  await openDirectory(page);
  await openFirstProfile(page);
  const dialog = page.getByRole('dialog');

  await expect(dialog).toContainText('Featured profile');
  for (const area of [
    'مشاوره کودک و نوجوان',
    'سوگ و فقدان',
    'روان‌درمانی فردی',
    'سایکوانکولوژی (روان‌شناسی سرطان)',
    'اضطراب و استرس',
  ]) {
    await expect(dialog, area).toContainText(area);
  }
  // The verification line she had is untouched: no new credential was added.
  await expect(dialog).toContainText('دارای پروانه تخصصی از سازمان نظام روان‌شناسی');
  await expect(dialog).toContainText('عضو سازمان نظام روان‌شناسی');
});

test('a Persian search finds a colleague through the filter she was given', async ({ page }) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  // A phrase with the zero-width joiner is typed; the filter is the same one.
  await directory.getByRole('searchbox').fill('سوگ و فقدان');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText('منیره حاتمی');
});

test('a search that matches nobody says so and can be cleared', async ({ page }) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  await directory.getByRole('searchbox').fill('zzz no such therapist');
  await expect(directory.getByRole('status')).toContainText('No therapist matches this search');
  await expect(page.getByTestId('therapist-list')).toHaveCount(0);

  await directory.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(cards(page)).toHaveCount(44);
  await expect(directory.getByRole('searchbox')).toHaveValue('');
});

test('the profile closes on Escape and returns the focus to its card', async ({ page }) => {
  await openDirectory(page);

  const card = cards(page).first().getByRole('button', { name: /View profile/ });
  await card.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(card).toBeFocused();
});

test('a request is recorded without the visitor’s name or phone number', async ({ page }) => {
  await openDirectory(page);
  await openFirstProfile(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Request an appointment' }).click();

  // The first day the calendar offers is today, so it is always bookable.
  await dialog
    .getByRole('group', { name: 'Jalali calendar' })
    .locator('button:not([disabled])')
    .first()
    .click();
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  // The step replaced the block the button lived in; the focus stays in the dialog.
  await expect(dialog).toBeFocused();
  await dialog.getByLabel('Full name').fill('کاربر آزمایشی');
  await dialog.getByLabel('Mobile number').fill('09120000000');
  await dialog.getByRole('button', { name: 'Submit request' }).click();

  await expect(dialog.getByText('Your request was recorded')).toBeVisible();
  await expect(dialog.getByText(/This is a request, not a confirmed appointment/)).toBeVisible();

  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORE);
  expect(stored).not.toBeNull();
  const requests = JSON.parse(stored ?? '[]') as Record<string, unknown>[];
  expect(requests).toHaveLength(1);
  expect(requests[0].status).toBe('pending-confirmation');
  expect(requests[0]).not.toHaveProperty('fullName');
  expect(requests[0]).not.toHaveProperty('mobile');
  expect(stored).not.toContain('09120000000');
  expect(stored).not.toContain('کاربر آزمایشی');
});

test('a hand-edited or older stored list cannot break the directory', async ({ page }) => {
  await page.addInitScript((key) => {
    window.localStorage.setItem(
      key,
      JSON.stringify([
        null,
        42,
        { reference: 'legacy-without-fields', fullName: 'کاربر قدیمی', mobile: '09120000000' },
        {
          reference: 'RP-2026-1000',
          therapistId: 'hatami',
          therapistNameFa: 'منیره حاتمی',
          mode: 'in-person',
          date: '1405/09/22',
          window: '۹ تا ۱۱',
          fullName: 'کاربر قدیمی',
          mobile: '09120000000',
          status: 'pending-confirmation',
          createdAt: '2026-12-13T00:00:00.000Z',
        },
      ]),
    );
  }, STORE);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await openDirectory(page);

  // The list still renders, and only the record that is a request survives.
  await expect(cards(page)).toHaveCount(44);
  await expect(page.getByText('RP-2026-1000')).toBeVisible();
  expect(errors).toEqual([]);

  // The name and the phone number an older version saved are gone from the device.
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORE);
  expect(stored).not.toBeNull();
  expect(stored).not.toContain('09120000000');
  expect(stored).not.toContain('کاربر قدیمی');
  expect(JSON.parse(stored ?? '[]')).toHaveLength(1);
});

/** The same measurement as e2e/a11y.spec.ts, scoped to one part of the page. */
async function touchTargets(page: Page, selector: string) {
  return page.evaluate((scoped) => {
    const root = document.querySelector(scoped) as HTMLElement | null;
    if (!root) return { missing: scoped, small: [], short: [] };
    const small: string[] = [];
    const short: string[] = [];
    for (const node of Array.from(root.querySelectorAll('*'))) {
      const el = node as HTMLElement;
      if (el.children.length > 0) continue;
      if (!el.textContent?.trim()) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 11.9) small.push(`${size}px “${el.textContent.trim().slice(0, 24)}”`);
    }
    for (const node of Array.from(root.querySelectorAll('button, input, a[href]'))) {
      const el = node as HTMLElement;
      if (el.closest('[aria-hidden="true"]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.height < 43.5) {
        const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim();
        short.push(`${Math.round(rect.height)}px “${label.slice(0, 30)}”`);
      }
    }
    return { small: small.slice(0, 12), short: short.slice(0, 12) };
  }, selector);
}

test('every control keeps a 44px target and no text drops below 12px', async ({ page }) => {
  await openDirectory(page);

  const list = await touchTargets(page, DIRECTORY);
  expect(list.small).toEqual([]);
  expect(list.short).toEqual([]);

  // The booking step holds the calendar, its month buttons and its day buttons.
  await openFirstProfile(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Request an appointment' }).click();

  const booking = await touchTargets(page, '[role="dialog"]');
  expect(booking.small).toEqual([]);
  expect(booking.short).toEqual([]);
});

test('every card shows its colleague’s own photograph, but for the one with a logo', async ({
  page,
}) => {
  await openDirectory(page);

  const list = page.getByTestId('therapist-list');
  await expect(list.getByTestId('portrait')).toHaveCount(44);

  // A card's photograph loads as it comes into view, so each one is scrolled
  // to before it is judged: a lazy image below the fold has no size yet and
  // would read as broken.
  const images = list.getByTestId('portrait').locator('img');
  const count = await images.count();
  expect(count).toBe(43);
  for (let index = 0; index < count; index += 1) {
    const image = images.nth(index);
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(
        () =>
          image.evaluate((node) => {
            const picture = node as HTMLImageElement;
            return picture.complete && picture.naturalWidth > 0;
          }),
        { timeout: 10_000 },
      )
      .toBe(true);
  }

  const frames = await list.getByTestId('portrait').evaluateAll((nodes) =>
    nodes.map((node) => {
      const card = node.closest('li');
      const name = card?.querySelector('h3')?.textContent?.trim() ?? '';
      const image = node.querySelector('img');
      return {
        name,
        kind: node.getAttribute('data-portrait'),
        src: image?.getAttribute('src') ?? null,
        hasImage: Boolean(image),
        loaded: image ? image.complete && image.naturalWidth > 0 : false,
        alt: image?.getAttribute('alt') ?? null,
      };
    }),
  );

  expect(frames).toHaveLength(44);
  const monograms = frames.filter((frame) => frame.kind !== 'photo');
  // One colleague's card carries the clinic's logo rather than a face, so her
  // frame keeps the monogram; no face is put where the clinic has none.
  expect(monograms.map((frame) => frame.name)).toEqual(['مژگان کشوری']);

  for (const frame of frames) {
    // Every frame belongs to the colleague whose name is on the card.
    expect(frame.name.length).toBeGreaterThan(2);
    if (frame.kind === 'photo') {
      expect(frame.hasImage, frame.name).toBe(true);
      expect(frame.loaded, frame.name).toBe(true);
      // The photograph names the person it belongs to, and is this repository's
      // own copy of the clinic's photograph.
      expect(frame.alt, frame.name).toBe(frame.name);
      expect(frame.src, frame.name).toMatch(/portraits\/[a-z-]+\.webp$/);
    } else {
      expect(frame.hasImage, frame.name).toBe(false);
    }
  }

  // The lead card, added to the list by the clinic, shows her own photograph.
  const lead = frames.find((frame) => frame.name === 'منیره حاتمی');
  expect(lead?.kind).toBe('photo');
  expect(lead?.src).toContain('portraits/hatami.webp');

  // No card shows a broken photograph.
  const broken = await page.evaluate(
    () =>
      Array.from(
        document.querySelectorAll<HTMLImageElement>('[data-testid="therapist-list"] img'),
      ).filter((image) => !image.complete || image.naturalWidth === 0).length,
  );
  expect(broken).toBe(0);
});

test('only the clinic’s therapists are listed, and the other two colleagues are not', async ({
  page,
}) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  // The directory lists the 44 therapists only; the group selector that used
  // to offer the lawyer and the website colleague is gone.
  await expect(cards(page)).toHaveCount(44);
  await expect(directory.getByRole('button', { name: /Therapists \(\d+\)|حقوقی|اداری و فنی/ })).toHaveCount(0);

  // The lawyer and the website colleague cannot be reached by search either.
  for (const name of ['محمدرضا حیدری', 'ابوالفضل امین زاده']) {
    await directory.getByRole('searchbox').fill(name);
    await expect(directory.getByRole('status'), name).toContainText(
      'No therapist matches this search',
    );
    await expect(page.getByTestId('therapist-list'), name).toHaveCount(0);
  }

  // Nor through a specialty: the lawyer's own area is kept on his record but
  // is not a filter, because a filter has to find a therapist.
  await directory.getByRole('searchbox').fill('');
  await expect(cards(page)).toHaveCount(44);
  const chips = await directory.locator('button[aria-pressed]').evaluateAll((nodes) =>
    nodes.map((node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
  );
  expect(chips).not.toContain('مشاورهٔ حقوق خانواده');

  // Every listed profile opens, and every one of them is a therapist.
  const first = cards(page).first();
  await expect(first).toContainText('منیره حاتمی');
  await first.getByRole('button', { name: /View profile/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText('does not take consultations');
});

test('the profile shows the colleague’s photograph and links the clinic’s own page', async ({
  page,
}) => {
  await openDirectory(page);
  await openFirstProfile(page);
  const dialog = page.getByRole('dialog');

  // The portrait in the profile is the colleague's own photograph, published
  // with the clinic's permission, and it names her.
  await expect(dialog.getByTestId('portrait')).toHaveCount(1);
  await expect(dialog.getByTestId('portrait')).toHaveAttribute('data-portrait', 'photo');
  const image = dialog.getByTestId('portrait').locator('img');
  await expect(image).toHaveAttribute('alt', 'منیره حاتمی');
  await expect(image).toHaveAttribute('src', /portraits\/hatami\.webp$/);
  await expect
    .poll(
      () =>
        image.evaluate((node) => {
          const picture = node as HTMLImageElement;
          return picture.complete && picture.naturalWidth > 0;
        }),
      { timeout: 10_000 },
    )
    .toBe(true);
  await expect(dialog.getByText(/republished with the centre’s permission/i)).toBeVisible();

  const source = dialog.getByRole('link', { name: /official source/i });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', /bineshnovin\.com/);
  await expect(source).toHaveAttribute('rel', 'noopener noreferrer');
});

test('the colleague whose card carries the clinic’s logo keeps her monogram and says why', async ({
  page,
}) => {
  await openDirectory(page);
  const directory = page.locator(DIRECTORY);

  await directory.getByRole('searchbox').fill('کشوری');
  await expect(cards(page)).toHaveCount(1);
  await cards(page).first().getByRole('button', { name: /View profile/ }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('portrait')).toHaveAttribute('data-portrait', 'monogram');
  await expect(dialog.getByTestId('portrait').locator('img')).toHaveCount(0);
  await expect(dialog.getByText(/sets the clinic’s logo beside this colleague/i)).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test('the booking calendar is on screen without scrolling', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .getByRole('button', { name: 'Pathways', exact: true })
      .click();
    await expect(page.getByTestId('therapist-directory')).toBeVisible();

    await openFirstProfile(page);
    const dialog = page.getByRole('dialog');
    // The dialog must not live inside <main>: its z-index 10 stacking context
    // put the phone navigation over the card's own buttons.
    expect(await dialog.evaluate((node) => Boolean(node.closest('main')))).toBe(false);
    await dialog.getByRole('button', { name: 'Request an appointment' }).click();

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    const calendar = dialog.getByRole('group', { name: 'Jalali calendar' });
    await expect(calendar).toBeVisible();

    const box = await calendar.boundingBox();
    expect(box).not.toBeNull();
    const measured = {
      top: Math.round(box!.y),
      bottom: Math.round(box!.y + box!.height),
      height: Math.round(box!.height),
      screen: viewport!.height,
      dialogScroll: await dialog.evaluate((node) => node.scrollTop),
    };
    // The month, its days and its buttons are on screen as the step opens.
    expect(measured.top, JSON.stringify(measured)).toBeGreaterThanOrEqual(0);
    expect(measured.bottom, JSON.stringify(measured)).toBeLessThanOrEqual(measured.screen);

    await expect(dialog.getByRole('button', { name: 'Previous month' })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Next month' })).toBeInViewport();
    const days = dialog.locator('[role="group"][aria-label="Jalali calendar"] > button');
    expect(await days.count()).toBeGreaterThanOrEqual(29);

    await dialog.getByRole('button', { name: 'Next month' }).click();
    await expect(dialog.getByRole('button', { name: 'Previous month' })).toBeEnabled();
  });
});

const SHORTLIST = 'ravanplus.support.shortlist.v1';

test('the shortlist keeps ids only, survives a reload and can be cleared', async ({ page }) => {
  await openDirectory(page);
  const featured = cards(page).first();
  await featured.getByRole('button', { name: /Save منیره حاتمی to the shortlist/ }).click();

  const bar = page.getByTestId('shortlist-bar');
  await expect(bar).toContainText('منیره حاتمی');
  await expect(featured.getByRole('button', { name: /Remove منیره حاتمی from the shortlist/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), SHORTLIST);
  expect(JSON.parse(stored ?? '[]')).toEqual(['hatami']);

  await page.reload();
  await expect(page.getByTestId('therapist-directory')).toBeVisible();
  await expect(page.getByTestId('shortlist-bar')).toContainText('منیره حاتمی');

  await page
    .getByTestId('shortlist-bar')
    .getByRole('button', { name: /Remove منیره حاتمی from the shortlist/ })
    .click();
  await expect(page.getByTestId('shortlist-bar')).toContainText('You have not saved a colleague yet');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), SHORTLIST)).toBe('[]');
});

test('two colleagues can be compared side by side and a fact the clinic does not state says so', async ({
  page,
}) => {
  await openDirectory(page);
  await page.getByTestId('shortlist-bar').getByRole('button', { name: 'Compare two colleagues' }).click();

  const panel = page.getByTestId('compare-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toBeFocused();
  await expect(panel.getByRole('heading', { name: 'Compare two colleagues' })).toBeVisible();
  await expect(panel.locator('select')).toHaveCount(2);

  // The Online row has no per-colleague statement in the source, so both sides
  // carry the clinic's confirmation badge rather than an invented 'no'.
  const onlineRow = panel.getByTestId('compare-row-online');
  await expect(onlineRow).toContainText('Needs confirmation from the clinic');
  // The in-person row is stated for the colleagues.
  await expect(panel.getByTestId('compare-row-in-person')).toContainText('In person — stated');

  const first = panel.locator('select').first();
  const before = await first.inputValue();
  const second = await panel.locator('select').last();
  const secondBefore = await second.inputValue();
  await panel.getByRole('button', { name: 'Swap the two colleagues' }).click();
  await expect(first).toHaveValue(secondBefore);
  await expect(second).toHaveValue(before);

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('sharing a profile gives the phone the stated summary and its own link', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: { text?: string; url?: string }) => {
        (window as unknown as { __shared?: typeof data }).__shared = data;
      },
    });
  });
  await openDirectory(page);
  await openFirstProfile(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Share', exact: true }).click();

  const shared = await page.evaluate(
    () => (window as unknown as { __shared?: { text?: string; url?: string } }).__shared,
  );
  expect(shared).toBeTruthy();
  expect(shared?.text).toContain('منیره حاتمی');
  expect(shared?.text).toContain('مشاور دانشگاه');
  expect(shared?.text).toContain('سوگ و فقدان');
  expect(shared?.url).toContain('#/pathways/hatami');
  expect(shared?.text).not.toMatch(/تلفن|شماره تماس|تعرفه/);
});

test('a shared profile link opens that colleague and printing keeps only the profile', async ({
  page,
}) => {
  await page.goto('/#/pathways/hatami');
  await expect(page.getByTestId('therapist-directory')).toBeVisible();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('منیره حاتمی');

  await page.evaluate(() => {
    (window as unknown as { __printed?: boolean }).__printed = false;
    window.print = () => {
      (window as unknown as { __printed?: boolean }).__printed = true;
    };
  });
  await dialog.getByRole('button', { name: 'Print profile' }).click();
  expect(await page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed)).toBe(
    true,
  );
  expect(await page.evaluate(() => document.body.classList.contains('printing-profile'))).toBe(true);

  await page.emulateMedia({ media: 'print' });
  const visibility = await page.evaluate(() => {
    const dialogNode = document.querySelector('[role="dialog"]') as HTMLElement;
    const directory = document.querySelector('[data-testid="therapist-directory"]') as HTMLElement;
    return {
      dialog: getComputedStyle(dialogNode).visibility,
      directory: getComputedStyle(directory).visibility,
      dialogBackground: getComputedStyle(dialogNode).backgroundColor,
    };
  });
  expect(visibility.dialog).toBe('visible');
  expect(visibility.directory).toBe('hidden');
  expect(visibility.dialogBackground).toBe('rgb(255, 255, 255)');
});

test('with no profile open, printing prints the current directory instead', async ({ page }) => {
  await openDirectory(page);
  await page.emulateMedia({ media: 'print' });
  const visibility = await page.evaluate(() => {
    const directory = document.querySelector('[data-testid="therapist-directory"]') as HTMLElement;
    const header = document.querySelector('header') as HTMLElement;
    return {
      directory: getComputedStyle(directory).visibility,
      header: getComputedStyle(header).visibility,
    };
  });
  expect(visibility.directory).toBe('visible');
  expect(visibility.header).toBe('hidden');
});

test('the directory still opens offline from the cached shell and says it may be stale', async ({
  page,
  context,
}) => {
  await openDirectory(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // The first load installs the worker; a second load is controlled by it and
  // caches the built assets the directory needs.
  await page.reload();
  await expect(page.getByTestId('therapist-directory')).toBeVisible();
  await context.setOffline(true);
  await page.reload();

  await expect(page.getByTestId('therapist-directory')).toBeVisible();
  await expect(cards(page)).toHaveCount(44);
  await expect(page.getByTestId('offline-notice')).toBeVisible();
  await expect(page.getByTestId('offline-notice')).toContainText('may not be up to date');
});

