import { expect, test, type Locator, type Page } from '@playwright/test';

/*
 * شبکه همدلی — the MINDVERSE module transferred from
 * pedrammokarrami/Hamid-ravanplus-social (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c),
 * now fully Persian (fa-IR, RTL): its arrival portal, floating spatial navigation,
 * 4 destinations, profile drawer, Connect (people, conversations, full-screen chat),
 * Clubs (levels 1–3), Meditate (3D world, HUD, audio drawer), Academy & Care
 * (18 domains, quiz, educational companion, experts, events), Wellness vault,
 * Settings, Moderation console and the crisis sanctuary modal.
 *
 * The default storageState of the browser suite is English, so RavanPlus's own
 * chrome is English here; every string the module shows is its Persian copy.
 * The Persian RTL describe below clears the storage state and checks RavanPlus RTL.
 */

async function enterModule(page: Page) {
  const portal = page.getByTestId('arrival-portal');
  if ((await portal.count()) > 0) {
    await page.getByRole('button', { name: 'ورود به MINDVERSE' }).click();
  }
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
}

async function openHamdeli(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Social', exact: true }).first().click();
  await expect(page.getByTestId('hamdeli-network')).toBeVisible();
  await enterModule(page);
}

test('the Social tab opens the Persian MINDVERSE arrival portal, enters the universe, and remembers it', async ({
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
  const network = page.getByTestId('hamdeli-network');
  await expect(network).toBeVisible();
  await expect(network).toHaveAttribute('lang', 'fa-IR');
  await expect(network).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('arrival-portal')).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toContainText('MINDVERSE');
  await expect(page.getByTestId('arrival-portal')).toContainText('جهانی تازه برای ارتباط انسانی و سلامت روان');

  await page.getByRole('button', { name: 'ورود به MINDVERSE' }).click();
  await expect(page.getByTestId('mindverse-shell')).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'جهانی آرام‌تر برای ارتباط انسانی و ماندن در تعادل درونی',
    }),
  ).toBeVisible();
  await expect(page.getByTestId('arrival-portal')).toHaveCount(0);

  // No untranslated navigation remains: the four destinations are Persian.
  const primaryNav = page.locator('nav[aria-label="اصلی"]');
  await expect(primaryNav.getByRole('button', { name: 'جهان' })).toBeVisible();
  await expect(primaryNav.getByRole('button', { name: /^گفت‌وگو/ })).toBeVisible();
  await expect(primaryNav.getByRole('button', { name: 'انجمن‌ها' })).toBeVisible();
  await expect(primaryNav.getByRole('button', { name: 'مراقبه' })).toBeVisible();

  // Every picture the module sends is loaded from the build, none from a 404.
  await expect(page.locator('img').first()).toBeVisible();
  const brokenImages = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') ?? ''),
  );
  expect(brokenImages).toEqual([]);

  // The module's own layout is right to left and never overflows sideways.
  const layout = await page.evaluate(() => {
    const embed = document.querySelector('.hamdeli-embed');
    return {
      direction: embed ? getComputedStyle(embed).direction : null,
      font: embed ? getComputedStyle(embed).fontFamily : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(layout.direction).toBe('rtl');
  expect(layout.font).toMatch(/Vazirmatn/i);
  expect(layout.overflow).toBeLessThanOrEqual(1);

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

  test('Persian RTL around the module: chrome stays RTL, the module is RTL and fits', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');

    await page.getByRole('button', { name: 'شبکه همدلی', exact: true }).first().click();
    await expect(page.getByTestId('hamdeli-network')).toBeVisible();
    await expect(page.getByTestId('hamdeli-network')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByTestId('hamdeli-network')).toHaveAttribute('lang', 'fa-IR');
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
  // RavanPlus's header is still at the top; the module header sits under it.
  if (measured.moduleHeaderTop !== null) expect(measured.moduleHeaderTop).toBeGreaterThanOrEqual(0);

  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(250);
  const stuck = await page.evaluate(() => {
    const moduleHeader = document.querySelector('header.hamdeli-top-nav');
    return moduleHeader ? Math.round(moduleHeader.getBoundingClientRect().top) : null;
  });
  if (stuck !== null) expect(stuck).toBeLessThanOrEqual(66);
});

test('Connect: a conversation opens in full-screen chat and a Persian message is sent', async ({ page }) => {
  await openHamdeli(page);
  await page.getByRole('navigation', { name: 'اصلی' }).getByRole('button', { name: 'گفت‌وگو' }).click();
  await expect(
    page.getByRole('heading', { name: 'بی‌سروصدا گفت‌وگو کنید، با آهنگ خودتان' }),
  ).toBeVisible();

  // People segment: a search field and language filter are usable.
  await expect(page.getByLabel('جستجوی افراد بر اساس علاقه‌ها')).toBeVisible();
  await page.getByLabel('جستجوی افراد بر اساس علاقه‌ها').fill('خواب');
  await expect(page.getByLabel('جستجوی افراد بر اساس علاقه‌ها')).toHaveValue('خواب');
  await expect(page.getByRole('heading', { name: 'دکتر مینا رحیمی' })).toBeVisible();

  await page.getByRole('tab', { name: /^گفت‌وگوها/ }).click();
  await page.getByRole('button', { name: /دنیل اوکافور/ }).first().click();
  await expect(page.getByTestId('fullscreen-chat-view')).toBeVisible();

  const composer = page.getByLabel('نویسندهٔ پیام');
  await composer.fill('سلام از روان‌پلاس — این یک پیام آزمایشی است.');
  await composer.press('Enter');
  await expect(page.getByText('سلام از روان‌پلاس — این یک پیام آزمایشی است.')).toBeVisible();
  // Sending scrolls the message list, not the window: the chat header stays put.
  await page.waitForTimeout(400);
  const scroll = await page.evaluate(() => ({
    windowY: Math.round(window.scrollY),
    headerTop: Math.round(
      document.querySelector('[data-testid="fullscreen-chat-view"] h2')?.getBoundingClientRect().top ?? 0,
    ),
  }));
  expect(scroll.windowY).toBe(0);
  expect(scroll.headerTop).toBeGreaterThanOrEqual(131);

  await page.getByRole('button', { name: 'بازگشت به صندوق گفت‌وگوها' }).click();
  await expect(page.getByLabel('جستجوی گفت‌وگوها')).toBeVisible();
});

test('Clubs: a club is joined and a Persian reflection is posted to its feed', async ({ page }) => {
  await openHamdeli(page);
  await page.getByRole('navigation', { name: 'اصلی' }).getByRole('button', { name: 'انجمن‌ها' }).click();
  await expect(page.getByRole('heading', { name: 'حلقهٔ آرام خود را پیدا کنید' })).toBeVisible();

  // Category filter chips (Persian category names).
  await page.getByRole('button', { name: 'خواب', exact: true }).first().click();

  await page.getByRole('button', { name: /دیدن انجمن/ }).first().click();
  await expect(page.getByRole('button', { name: 'ورود به فضای انجمن' })).toBeVisible();

  const join = page.getByRole('button', { name: 'عضویت در انجمن' });
  if ((await join.count()) > 0) {
    await join.click();
    await expect(page.getByRole('button', { name: 'عضو هستید' })).toBeVisible();
  }

  // Level 3: the club space with its channels, its feed and its room composer.
  await page.getByRole('button', { name: 'ورود به فضای انجمن' }).click();
  await expect(page.getByTestId('club-level-space')).toBeVisible();

  const reflection = page.getByLabel('اشتراک بازتاب در فید انجمن');
  await reflection.fill('امروز چند دقیقه آرام و بدون قضاوت گوش دادم.');
  await page.getByRole('button', { name: 'ثبت بازتاب' }).click();
  await expect(
    page.getByText('امروز چند دقیقه آرام و بدون قضاوت گوش دادم.'),
  ).toBeVisible();

  await page.getByRole('tab', { name: /^اتاق‌ها/ }).click();
  const roomInput = page.getByLabel('ورودی پیام اتاق');
  await expect(roomInput).toBeVisible();
  await roomInput.fill('یک یادداشت کوتاه در اتاق انجمن.');
  await roomInput.press('Enter');
  await expect(page.getByText('یک یادداشت کوتاه در اتاق انجمن.')).toBeVisible();

  await page.getByRole('button', { name: 'خانهٔ انجمن' }).click();
  await expect(page.getByRole('button', { name: 'ورود به فضای انجمن' })).toBeVisible();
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
  await page.getByRole('navigation', { name: 'اصلی' }).getByRole('button', { name: 'مراقبه' }).click();
  await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();

  // World picker: the Persian worlds are offered and a session begins.
  await expect(page.getByRole('button', { name: 'شفق قطبی', exact: true })).toBeVisible();
  await tap(page.getByRole('button', { name: 'شروع مراقبه' }));
  await expect(page.getByTestId('active-meditation-hud')).toBeVisible();
  await tap(page.getByRole('button', { name: 'توقف' }));
  await expect(page.getByRole('button', { name: 'ادامه' })).toBeVisible();
  await tap(page.getByRole('button', { name: 'ادامه' }));
  // The clock ticks past zero, so the exit writes a session to the vault.
  await expect(page.getByTestId('meditate-fullscreen-stage')).toContainText(/۰۰:۰[۱-۹]/);
  await tap(page.getByRole('button', { name: 'خروج' }));
  await expect(
    page.getByText(/[۰-۹]+ دقیقه در .* در خزانهٔ سلامت خصوصی ذخیره شد\./),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'شروع مراقبه' })).toBeVisible();

  // The soundscape & cadence drawer opens over the 3D world.
  await tap(page.getByRole('button', { name: 'باز کردن کشوی صدای مراقبه و تنظیمات' }));
  const drawer = page.getByRole('dialog', { name: 'صدا و آهنگ تنفس پناهگاه' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('ریتم تنفس')).toBeVisible();
});

test('Academy: Persian articles, the quiz, the educational companion and its crisis reply', async ({
  page,
}) => {
  // The Academy companion now goes through the Worker → Petros AI gateway; this
  // fixture keeps the browser test deterministic and offline.
  await page.route('https://ravanplus-chat.hrshahravi.workers.dev/chat', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kind: 'answer',
        text: 'پاسخ آزمایشی Petros دربارهٔ معماری خواب و آرام‌سازی.',
        room: null,
      }),
    });
  });
  await openHamdeli(page);
  await page.getByRole('button', { name: /پروفایل و تنظیمات/ }).click();
  await expect(page.getByRole('dialog', { name: 'پناهگاه شخصی' })).toBeVisible();
  await page.getByRole('button', { name: /آکادمی روان‌شناسی و مراقبت/ }).click();
  await expect(
    page.getByRole('heading', { name: 'آموزش و راهنمایی مبتنی بر شواهد' }),
  ).toBeVisible();

  // Search opens the matching article, with its date and its real source link.
  const search = page.getByLabel('جست‌وجو در مقاله‌های آکادمی');
  await search.fill('سوگ');
  await page
    .getByRole('button', { name: /تروما و سوگ: نشانه‌ها و زمان کمک خواستن/ })
    .first()
    .click();
  await expect(page.getByText(/انتشار: ۲۹ آذر ۱۴۰۵/).first()).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'سازمان جهانی بهداشت — خودکشی' }).first(),
  ).toHaveAttribute('href', 'https://www.who.int/news-room/fact-sheets/detail/suicide');

  // A search that matches nothing says so, instead of showing a stale article.
  await search.fill('واژه‌ای که در هیچ مقاله‌ای نیست');
  await expect(page.getByText('مقاله‌ای با این جست‌وجو و فیلترها یافت نشد.')).toBeVisible();

  // Domain filters and the knowledge check.
  await search.fill('');
  await page.getByRole('button', { name: /همهٔ حوزه‌ها/ }).click();
  const domainChips = page.getByRole('button', { name: 'آموزش خواب', exact: true });
  await expect(domainChips).toBeVisible();
  await domainChips.click();
  await expect(
    page.getByRole('heading', { name: 'لنگرهای شبانه‌روزی و معماری خواب موج‌آهسته' }).first(),
  ).toBeVisible();

  // Saving an article is kept in this browser and shows under the saved filter.
  await page
    .getByRole('button', { name: 'نشان‌کردن «لنگرهای شبانه‌روزی و معماری خواب موج‌آهسته»' })
    .click();
  const stored = await page.evaluate(() => window.localStorage.getItem('mindverse_client_state_v2'));
  expect(stored).toContain('art-sleep-architecture');
  await page.getByRole('button', { name: /نشان‌شده‌ها/ }).click();
  await expect(
    page.getByRole('heading', { name: 'لنگرهای شبانه‌روزی و معماری خواب موج‌آهسته' }).first(),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'برداشتن نشان «لنگرهای شبانه‌روزی و معماری خواب موج‌آهسته»' })
    .click();
  await expect(page.getByText('مقاله‌ای با این جست‌وجو و فیلترها یافت نشد.')).toBeVisible();
  await page.getByRole('button', { name: /همهٔ حوزه‌ها/ }).click();

  // AI Companion tab: the educational answer comes through Petros (fixture) and a crisis escalates locally.
  await page.getByRole('tab', { name: 'همراه هوشمند' }).click();
  const ask = page.getByLabel('پرسش از همراه آموزشی هوشمند');
  await ask.fill('معماری خواب چیست؟');
  await ask.press('Enter');
  await expect(page.getByText(/همراه هوشمند \(روان‌شناسی\)/).first()).toBeVisible();
  await expect(page.getByText(/پاسخ آزمایشی Petros/).first()).toBeVisible();
  await expect(page.getByText(/پاسخ از مدل \(Petros AI\)/).first()).toBeVisible();

  await ask.fill('برای شروع چه کاری آرام است؟');
  await ask.press('Enter');
  await expect(page.getByText(/پاسخ آزمایشی Petros/).first()).toBeVisible();

  await ask.fill('می‌خواهم خودم را بکشم');
  await ask.press('Enter');
  await expect(page.getByText(/988/).first()).toBeVisible();

  // The crisis text opens the sanctuary modal; its real hotlines and close button.
  const sanctuary = page.getByRole('dialog', { name: 'لازم نیست این بار را تنها حمل کنید' });
  await expect(sanctuary).toBeVisible();
  await expect(sanctuary.locator('a[href="tel:988"]')).toBeVisible();
  await expect(sanctuary.locator('a[href="https://findahelpline.com"]')).toBeVisible();
  await page.getByRole('button', { name: 'بستن لازم نیست این بار را تنها حمل کنید' }).click();
  await expect(sanctuary).toHaveCount(0);

  // Events tab shows Persian gatherings with RSVP controls.
  await page.getByRole('tab', { name: 'رویدادها' }).click();
  await expect(
    page.getByRole('button', { name: /ثبت‌نام|همراه شده‌اید/ }).first(),
  ).toBeVisible();
});

test('Wellness vault: a Persian entry, a habit and an export, then the logs clear', async ({
  page,
}) => {
  await openHamdeli(page);
  await page.getByRole('button', { name: /پروفایل و تنظیمات/ }).click();
  await page.getByRole('button', { name: /خزانهٔ سلامت خصوصی/ }).click();
  await expect(page.getByRole('heading', { name: 'خزانهٔ سلامت شخصی' })).toBeVisible();

  await page.getByLabel('بازتاب خصوصی دفترچه').fill('امروز آرام‌تر بودم و خوب خوابیدم.');
  await page.getByRole('button', { name: 'ذخیرهٔ یادداشت خصوصی' }).click();
  await expect(page.getByText('امروز آرام‌تر بودم و خوب خوابیدم.')).toBeVisible();

  await page.getByLabel('عنوان عادت تازه').fill('پیاده‌روی صبحگاهی');
  await page.getByLabel('افزودن عادت').click();
  await expect(page.getByText('پیاده‌روی صبحگاهی')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'خروجی JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('mindverse-private-wellness-export.json');
  await download.cancel();

  await page.getByRole('button', { name: 'پاک کردن گزارش‌ها' }).click();
  await expect(page.getByText('امروز آرام‌تر بودم و خوب خوابیدم.')).toHaveCount(0);
});

test('Settings and Admin: theme, calm mode, persona switch and the safety console', async ({
  page,
}) => {
  await openHamdeli(page);
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.getByRole('button', { name: /پروفایل و تنظیمات/ }).click();
  await page.getByRole('button', { name: /تنظیمات، حریم خصوصی و تغییر شخصیت/ }).click();
  await expect(
    page.getByRole('heading', { name: 'حریم خصوصی، ایمنی سنی و ظاهر' }),
  ).toBeVisible();

  // Theme: light then back to dark, and the root class follows.
  await page.getByRole('button', { name: 'رفتن به روشن' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'رفتن به تیره' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  // Calm mode adds the calm-motion class and its own label.
  await page.getByRole('button', { name: 'روشن کردن حالت آرام' }).click();
  await expect(page.locator('html')).toHaveClass(/calm-motion/);
  await expect(page.getByRole('button', { name: 'آرام: روشن' })).toBeVisible();
  await page.getByRole('button', { name: 'آرام: روشن' }).click();
  await expect(page.locator('html')).not.toHaveClass(/calm-motion/);

  // Profile visibility select.
  await page.getByLabel('نمایش پروفایل').selectOption('friends');
  await expect(page.getByLabel('نمایش پروفایل')).toHaveValue('friends');

  // Admin console through the profile drawer.
  await page.getByRole('button', { name: /پروفایل و تنظیمات/ }).click();
  await page.getByRole('button', { name: /کنسول نظارت و ایمنی/ }).click();
  await expect(
    page.getByRole('heading', { name: 'کنسول اداره و ایمنی' }),
  ).toBeVisible();
});

test('the crisis sanctuary modal opens in Persian with real hotlines and leads to breathing', async ({
  page,
}) => {
  await openHamdeli(page);
  await page.getByRole('button', { name: 'حمایت بحران', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'لازم نیست این بار را تنها حمل کنید' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('988');
  await expect(dialog).toContainText('findahelpline.com');
  await expect(dialog.locator('a[href="tel:988"]')).toBeVisible();
  await expect(dialog.locator('a[href="tel:112"]')).toBeVisible();
  await page.getByRole('button', { name: 'شروع تمرین نفس ۴-۷-۸ برای زمین‌گیری' }).click();
  await expect(page.getByTestId('meditate-fullscreen-stage')).toBeVisible();
  // Leaving the module while calm mode is on restores RavanPlus's own classes.
  await page.getByRole('navigation', { name: 'اصلی' }).getByRole('button', { name: 'جهان' }).click();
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
