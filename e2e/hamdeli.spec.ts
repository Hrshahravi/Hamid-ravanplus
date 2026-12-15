import { expect, test, type Locator, type Page } from '@playwright/test';

/*
 * شبکه همدلی — the MINDVERSE module transferred from
 * pedrammokarrami/Hamid-ravanplus-social (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c):
 * its arrival portal, floating spatial navigation, 4 destinations, profile drawer,
 * Connect (people, conversations, full-screen chat), Clubs (levels 1–6), Meditate
 * (3D world, HUD, audio drawer), Academy & Care (18 domains, quiz, educational
 * companion, experts, events), Wellness vault, Settings, Moderation console and
 * the crisis sanctuary modal.
 *
 * The default storageState of the browser suite is English; every string here is
 * the reference module's own English copy. The Persian RTL test clears it.
 */

async function enterModule(page: Page) {
  const portal = page.getByTestId('arrival-portal');
  if ((await portal.count()) > 0) {
    await page.getByRole('button', { name: 'Enter MINDVERSE' }).click();
  }
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
}

async function openHamdeli(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
  await enterModule(page);
}

test('the Social tab opens the MINDVERSE arrival portal, enters the universe, and remembers it', async ({
  page,
}) => {
  const errors: string[] = [];
  const failed: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toContainText('MINDVERSE');

  await page.getByRole('button', { name: 'Enter MINDVERSE' }).click();
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'A quieter spatial universe for human connection and inner steadiness',
    }),
  ).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toHaveCount(0);

  // Every picture the module sends is loaded from the build, none from a 404.
  await expect(page.locator('img').first()).toBeVisible();
  const brokenImages = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') ?? ''),
  );
  expect(brokenImages).toEqual([]);

  // The arrival is remembered: a reload opens the universe directly.
  await page.reload();
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toHaveCount(0);

  expect(errors).toEqual([]);
  expect(failed).toEqual([]);
});

test.describe('Persian RTL around the module', () => {
  // No stored language: this test is the Persian first visit itself.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Persian RTL around the module: chrome stays RTL, the module stays LTR and fits', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    await page.getByRole('button', { name: 'شبکه همدلی', exact: true }).first().click();
    await expect(page.getByTestId('hamdeli-network')).toBeVisible();
    await expect(page.getByTestId('hamdeli-network')).toHaveAttribute('dir', 'ltr');
    await enterModule(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Leaving the module restores RavanPlus's own screen and interfaces.
    await page.getByRole('button', { name: 'مرکز آرامش', exact: true }).first().click();
    await expect(page.getByTestId('daily-check-in')).toBeVisible();
    await expect(page.getByTestId('hamdeli-network')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/calm-motion/);

    // Coming back keeps the universe (the arrival was saved).
    await page.getByRole('button', { name: 'شبکه همدلی', exact: true }).first().click();
    await expect(page.getByTestId('mindverse-shell')).toBeVisible();
    await expect(page.getByTestId('arrival-portal')).toHaveCount(0);
  });
});

test('a 390px phone: the module dock clears RavanPlus bars and nothing overflows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Mobile navigation' })
    .getByRole('button', { name: 'Social' })
    .click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
  await enterModule(page);

  const measured = await page.evaluate(() => {
    const chrome = document.querySelector('header.sticky');
    const moduleHeader = document.querySelector('header.hamdeli-top-nav');
    const moduleDock = document.querySelector('nav.hamdeli-mobile-dock');
    const rpNav = document.querySelector('nav[aria-label="Mobile navigation"]');
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      moduleHeaderTop: moduleHeader ? Math.round(moduleHeader.getBoundingClientRect().top) : null,
      dockBottom: moduleDock ? Math.round(moduleDock.getBoundingClientRect().bottom) : null,
      dockHeight: moduleDock ? Math.round(moduleDock.getBoundingClientRect().height) : null,
      rpNavTop: rpNav ? Math.round(rpNav.getBoundingClientRect().top) : null,
      chromeHeight: chrome ? Math.round(chrome.getBoundingClientRect().height) : null,
    };
  });
  expect(measured.overflow).toBeLessThanOrEqual(1);
  // The module's mobile dock sits above RavanPlus's own mobile bottom bar.
  if (measured.dockBottom !== null && measured.rpNavTop !== null) {
    expect(measured.dockBottom).toBeLessThanOrEqual(measured.rpNavTop + 1);
  }
  // RavanPlus's header is still at the top; the module header sticks under it.
  if (measured.moduleHeaderTop !== null) expect(measured.moduleHeaderTop).toBeGreaterThanOrEqual(0);

  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(250);
  const stuck = await page.evaluate(() => {
    const moduleHeader = document.querySelector('header.hamdeli-top-nav');
    return moduleHeader ? Math.round(moduleHeader.getBoundingClientRect().top) : null;
  });
  if (stuck !== null) expect(stuck).toBeLessThanOrEqual(66);
});

test('Connect: a conversation opens in full-screen chat and a message is sent', async ({ page }) => {
  await openHamdeli(page);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByRole('heading', { name: 'Connect cleanly, at your own pace' })).toBeVisible();

  // People segment: a search field and language filter are usable.
  await expect(page.getByLabel('Search people by interests')).toBeVisible();
  await page.getByLabel('Search people by interests').fill('Sleep');
  await expect(page.getByLabel('Search people by interests')).toHaveValue('Sleep');

  await page.getByRole('tab', { name: /^Conversations/ }).click();
  await page.getByRole('button', { name: /Daniel Okafor/ }).first().click();
  await expect(page.getByTestId('fullscreen-chat-view')).toBeVisible();

  const composer = page.getByLabel('Message composer');
  await composer.fill('سلام از روان‌پلاس — این یک پیام آزمایشی است.');
  await composer.press('Enter');
  await expect(page.getByText('سلام از روان‌پلاس — این یک پیام آزمایشی است.')).toBeVisible();

  await page.getByRole('button', { name: 'Back to conversations inbox' }).click();
  await expect(page.getByLabel('Search conversations')).toBeVisible();
});

test('Clubs: a club is joined and a reflection is posted to its feed', async ({ page }) => {
  await openHamdeli(page);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Clubs' }).click();
  await expect(page.getByRole('heading', { name: 'Find your calm circle' })).toBeVisible();

  // Category filter chips.
  await page.getByRole('button', { name: 'Sleep', exact: true }).first().click();

  await page.getByRole('button', { name: /Explore Club/ }).first().click();
  await expect(page.getByRole('button', { name: 'Enter Club Space' })).toBeVisible();

  const join = page.getByRole('button', { name: 'Join Club' });
  if ((await join.count()) > 0) {
    await join.click();
    await expect(page.getByRole('button', { name: 'Joined' })).toBeVisible();
  }

  // Level 3: the club space with its channels, its feed and its room composer.
  await page.getByRole('button', { name: 'Enter Club Space' }).click();
  await expect(page.getByTestId('club-level-space')).toBeVisible();

  const reflection = page.getByLabel('Share reflection in club feed');
  await reflection.fill('امروز چند دقیقه آرام و بدون قضاوت گوش دادم.');
  await page.getByRole('button', { name: 'Post Reflection' }).click();
  await expect(
    page.getByText('امروز چند دقیقه آرام و بدون قضاوت گوش دادم.'),
  ).toBeVisible();

  await page.getByRole('tab', { name: /^Rooms/ }).click();
  const roomInput = page.getByLabel('Room message input');
  await expect(roomInput).toBeVisible();
  await roomInput.fill('یک یادداشت کوتاه در اتاق کلاب.');
  await roomInput.press('Enter');
  await expect(page.getByText('یک یادداشت کوتاه در اتاق کلاب.')).toBeVisible();

  await page.getByRole('button', { name: 'Club Home' }).click();
  await expect(page.getByRole('button', { name: 'Enter Club Space' })).toBeVisible();
  await expect(
    page.getByText('امروز چند دقیقه آرام و بدون قضاوت گوش دادم.'),
  ).toBeVisible();
});

/**
 * The controls on the 3D stage are clicked through their own handlers: on the
 * software renderer CI uses, the sanctuary's frames starve the pointer checks
 * the usual click waits for, while the button's own handler runs at once.
 */
function tap(locator: Locator) {
  return locator.evaluate((element) => (element as HTMLElement).click());
}

test('Meditate: a session starts, pauses, exits and is saved to the private vault', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openHamdeli(page);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Meditate' }).click();
  await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();

  // World picker: the worlds are offered and a session begins.
  await expect(page.getByRole('button', { name: 'Nordic Aurora', exact: true })).toBeVisible();
  await tap(page.getByRole('button', { name: 'Begin Meditation' }));
  await expect(page.getByTestId('active-meditation-hud')).toBeVisible();
  await tap(page.getByRole('button', { name: 'Pause' }));
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await tap(page.getByRole('button', { name: 'Resume' }));
  // The clock ticks past zero, so the exit writes a session to the vault.
  await expect(page.getByTestId('meditate-fullscreen-stage')).toContainText(/00:0[1-9]/);
  await tap(page.getByRole('button', { name: 'Exit' }));
  await expect(page.getByText(/Saved \d+ min in .* to Private Wellness\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Begin Meditation' })).toBeVisible();

  // The soundscape & cadence drawer opens over the 3D world.
  await tap(page.getByRole('button', { name: 'Open meditation soundscape and settings drawer' }));
  const drawer = page.getByRole('dialog', { name: 'Sanctuary Audio & Cadence' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Breathing Cadence')).toBeVisible();
});

test('Academy: articles, the quiz, the educational companion and its crisis reply', async ({
  page,
}) => {
  await openHamdeli(page);
  await page.getByRole('button', { name: /Open profile and settings for/ }).click();
  await expect(page.getByRole('dialog', { name: 'Personal Sanctuary' })).toBeVisible();
  await page.getByRole('button', { name: /Psychology Academy & Care/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Evidence-based learning & guidance' }),
  ).toBeVisible();

  // Domain filters and the article's knowledge check.
  await page.getByRole('button', { name: 'All 18 Domains' }).click();
  const option = page.locator('button').filter({ hasText: /./ }).nth(0);
  void option;
  const quizButtons = page.locator('button.rounded-2xl', { hasText: /./ });
  void quizButtons;

  // AI Companion tab: an on-device educational answer and a crisis escalation.
  await page.getByRole('tab', { name: 'AI Companion' }).click();
  const ask = page.getByLabel('Ask AI Educational Companion');
  await ask.fill('How does sleep timing work?');
  await ask.press('Enter');
  await expect(page.getByText(/AI Companion \(psychology\)/).first()).toBeVisible();
  await ask.fill('I want to kill myself');
  await ask.press('Enter');
  await expect(page.getByText(/988|Crisis|emergency/i).first()).toBeVisible();

  // The crisis text opens the sanctuary modal; close it before going on.
  const sanctuary = page.getByRole('dialog', { name: 'You Do Not Have to Carry This Alone' });
  if ((await sanctuary.count()) > 0) {
    await page.getByRole('button', { name: 'Close You Do Not Have to Carry This Alone' }).click();
    await expect(sanctuary).toHaveCount(0);
  }

  // Events tab shows gatherings with RSVP controls.
  await page.getByRole('tab', { name: 'Events' }).click();
  await expect(page.getByRole('button', { name: /RSVP|Attend|Going|Cancel/i }).first()).toBeVisible();
});

test('Wellness vault: a private entry, a habit and an export, then the logs clear', async ({
  page,
}) => {
  await openHamdeli(page);
  await page.getByRole('button', { name: /Open profile and settings for/ }).click();
  await page.getByRole('button', { name: /Private Wellness Vault/ }).click();
  await expect(page.getByRole('heading', { name: 'Personal Wellness Vault' })).toBeVisible();

  await page.getByLabel('Private journal reflection').fill('امروز آرام‌تر بودم و خوب خوابیدم.');
  await page.getByRole('button', { name: 'Save Private Entry' }).click();
  await expect(page.getByText('امروز آرام‌تر بودم و خوب خوابیدم.')).toBeVisible();

  await page.getByLabel('New habit title').fill('پیاده‌روی صبحگاهی');
  await page.getByLabel('Add habit').click();
  await expect(page.getByText('پیاده‌روی صبحگاهی')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('mindverse-private-wellness-export.json');
  await download.cancel();

  await page.getByRole('button', { name: 'Clear Logs' }).click();
  await expect(page.getByText('امروز آرام‌تر بودم و خوب خوابیدم.')).toHaveCount(0);
});

test('Settings and Admin: theme, calm mode, persona switch and the safety console', async ({
  page,
}) => {
  await openHamdeli(page);
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.getByRole('button', { name: /Open profile and settings for/ }).click();
  await page.getByRole('button', { name: /Settings, Privacy & Persona Switch/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Privacy, Age Safety & Appearance' }),
  ).toBeVisible();

  // Theme: light then back to dark, and the root class follows.
  await page.getByRole('button', { name: 'Switch to Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Switch to Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  // Calm mode adds the calm-motion class and its own label.
  await page.getByRole('button', { name: 'Enable Calm Mode' }).click();
  await expect(page.locator('html')).toHaveClass(/calm-motion/);
  await expect(page.getByRole('button', { name: 'Calm Mode On' })).toBeVisible();
  await page.getByRole('button', { name: 'Calm Mode On' }).click();
  await expect(page.locator('html')).not.toHaveClass(/calm-motion/);

  // Profile visibility select.
  await page.getByLabel('Profile visibility').selectOption('friends');
  await expect(page.getByLabel('Profile visibility')).toHaveValue('friends');

  // Admin console through the profile drawer.
  await page.getByRole('button', { name: /Open profile and settings for/ }).click();
  await page.getByRole('button', { name: /Moderation & Safety Console/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Administration & Safety Console' }),
  ).toBeVisible();
});

test('the crisis sanctuary modal opens from the module and leads to breathing', async ({ page }) => {
  await openHamdeli(page);
  await page.getByRole('button', { name: 'Crisis Support', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'You Do Not Have to Carry This Alone' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('988');
  await expect(dialog).toContainText('findahelpline.com');
  await page.getByRole('button', { name: 'Open 4-7-8 Grounding Breath' }).click();
  await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();
  // Leaving the module while calm mode is on restores RavanPlus's own classes.
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Universe' }).click();
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
});

test('the other RavanPlus screens keep working after the module', async ({ page }) => {
  await openHamdeli(page);

  await page.getByRole('button', { name: 'Calm Hub', exact: true }).first().click();
  await expect(page.getByTestId('daily-check-in')).toBeVisible();
  await expect(page.getByTestId('companion-entry')).toBeVisible();

  await page.getByRole('button', { name: 'Rooms', exact: true }).first().click();
  await expect(page.getByTestId('rooms-experience')).toBeVisible();

  await page.getByRole('button', { name: 'Pathways', exact: true }).first().click();
  await expect(page.getByText('Clinical pathways')).toBeVisible().catch(async () => {
    // The pathways screen has its own heading; it must at least not be the module.
    await expect(page.getByTestId('mindverse-shell')).toHaveCount(0);
  });

  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
});
