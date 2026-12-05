import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

test('no horizontal overflow at any supported viewport', async ({ page }) => {
  const offenders: string[] = [];
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const measured = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const wider = Array.from(document.querySelectorAll('body *'))
        .filter((node) => {
          const rect = (node as HTMLElement).getBoundingClientRect();
          return rect.width > 0 && rect.right > width + 1;
        })
        .slice(0, 5)
        .map(
          (node) =>
            `${node.tagName.toLowerCase()}.${String((node as HTMLElement).className).slice(0, 40)}`,
        );
      return { amount: document.documentElement.scrollWidth - width, wider };
    });
    if (measured.amount > 1) {
      offenders.push(
        `${viewport.width}x${viewport.height}: ${measured.amount}px wider — ${measured.wider.join(' | ')}`,
      );
    }
  }
  test.info().annotations.push({
    type: 'viewports',
    description: VIEWPORTS.map((v) => `${v.width}x${v.height}`).join(', '),
  });
  expect(offenders).toEqual([]);
});

test('no visible interface text is smaller than 12px', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    const out: string[] = [];
    for (const node of Array.from(document.querySelectorAll('body *'))) {
      const el = node as HTMLElement;
      if (el.children.length > 0) continue;
      const text = el.textContent?.trim();
      if (!text) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (Number(style.opacity) === 0) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const size = parseFloat(style.fontSize);
      if (Number.isFinite(size) && size < 11.9) {
        out.push(`${size.toFixed(1)}px — "${text.slice(0, 30)}" (${el.tagName.toLowerCase()})`);
      }
    }
    return out.slice(0, 20);
  });
  expect(offenders).toEqual([]);
});

test('every visible control is at least 44 pixels tall', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    const out: string[] = [];
    const selector =
      'a[href], button, select, textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])';
    for (const node of Array.from(document.querySelectorAll(selector))) {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (rect.height < 43.5) {
        const label = (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName)
          .trim()
          .slice(0, 30);
        out.push(`${Math.round(rect.height)}px — "${label}"`);
      }
    }
    return out.slice(0, 20);
  });
  expect(offenders).toEqual([]);
});

test('sliders keep an accessible name instead of a 44px track', async ({ page }) => {
  await page.goto('/');
  const unnamed = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input[type="range"]'))
      .filter((el) => !(el.getAttribute('aria-label') || el.id || el.closest('label')))
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(unnamed).toEqual([]);
});

test('checked boxes and their labels together form a 44 pixel target', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    const out: string[] = [];
    for (const node of Array.from(
      document.querySelectorAll('input[type="checkbox"], input[type="radio"]'),
    )) {
      const el = node as HTMLElement;
      if (el.closest('[aria-hidden="true"]')) continue;
      const label = el.closest('label') ?? el;
      const rect = label.getBoundingClientRect();
      if (rect.height < 43.5) {
        out.push(`${Math.round(rect.height)}px — "${label.textContent?.trim().slice(0, 30)}"`);
      }
    }
    return out.slice(0, 20);
  });
  expect(offenders).toEqual([]);
});

test('keyboard focus is visible', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      tag: el.tagName,
      outlineWidth: parseFloat(style.outlineWidth || '0'),
      boxShadow: style.boxShadow,
    };
  });
  expect(focused).not.toBeNull();
  const visible = (focused?.outlineWidth ?? 0) > 0 || (focused?.boxShadow ?? 'none') !== 'none';
  expect(visible).toBe(true);
});
