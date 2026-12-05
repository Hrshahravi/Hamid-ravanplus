import { expect, test } from '@playwright/test';

const VIEWPORTS = [320, 360, 390, 430, 768, 1024, 1280, 1440];

for (const width of VIEWPORTS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const measured = await page.evaluate(() => {
      const screenWidth = document.documentElement.clientWidth;
      const wider = Array.from(document.querySelectorAll('body *'))
        .filter((node) => {
          const rect = (node as HTMLElement).getBoundingClientRect();
          return rect.width > 0 && rect.right > screenWidth + 1;
        })
        .slice(0, 4)
        .map(
          (node) =>
            `${node.tagName.toLowerCase()}.${String((node as HTMLElement).className).slice(0, 48)}`,
        );
      return { amount: document.documentElement.scrollWidth - screenWidth, wider };
    });
    expect(measured.amount, measured.wider.join(' | ')).toBeLessThanOrEqual(1);
  });
}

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

test('every text colour meets the WCAG 2.2 AA contrast ratio', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    type Triple = [number, number, number];
    const parse = (value: string): [number, number, number, number] => {
      const text = value.trim();
      // Chromium reports Tailwind v4 colours as oklch(), so parse that first.
      const oklch = /oklch\(([^)]+)\)/.exec(text);
      if (oklch) {
        const parts = oklch[1].split(/[\s/]+/).filter(Boolean);
        const light = parseFloat(parts[0] ?? '0');
        const chroma = parseFloat(parts[1] ?? '0');
        const hue = parseFloat(parts[2] ?? '0');
        const alpha = parts[3] !== undefined ? parseFloat(parts[3]) : 1;
        const rad = (hue * Math.PI) / 180;
        const aAxis = chroma * Math.cos(rad);
        const bAxis = chroma * Math.sin(rad);
        const lPrime = light + 0.3963377774 * aAxis + 0.2158037573 * bAxis;
        const mPrime = light - 0.1055613458 * aAxis - 0.0638541728 * bAxis;
        const sPrime = light - 0.0894841775 * aAxis - 1.291485548 * bAxis;
        const l = lPrime ** 3;
        const m = mPrime ** 3;
        const s = sPrime ** 3;
        const toSrgb = (channel: number): number => {
          const clamped = Math.min(1, Math.max(0, channel));
          const encoded =
            clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
          return encoded * 255;
        };
        return [
          toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
          toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
          toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
          Number.isFinite(alpha) ? alpha : 1,
        ];
      }
      const match = /rgba?\(([^)]+)\)/.exec(text);
      if (!match) return [0, 0, 0, 0];
      const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    const composite = (
      top: [number, number, number, number],
      bottom: Triple,
    ): Triple => {
      const alpha = top[3];
      return [
        top[0] * alpha + bottom[0] * (1 - alpha),
        top[1] * alpha + bottom[1] * (1 - alpha),
        top[2] * alpha + bottom[2] * (1 - alpha),
      ];
    };
    const luminance = (rgb: Triple): number => {
      const channel = (value: number): number => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    };
    const ratio = (a: Triple, b: Triple): number => {
      const first = luminance(a);
      const second = luminance(b);
      return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    };
    const backgroundOf = (element: HTMLElement): Triple => {
      const layers: [number, number, number, number][] = [];
      let node: HTMLElement | null = element;
      while (node) {
        const colour = parse(getComputedStyle(node).backgroundColor);
        if (colour[3] > 0) layers.push(colour);
        node = node.parentElement;
      }
      let result: Triple = [7, 11, 20];
      for (let i = layers.length - 1; i >= 0; i -= 1) result = composite(layers[i], result);
      return result;
    };

    const out: string[] = [];
    for (const node of Array.from(document.querySelectorAll('body *'))) {
      const el = node as HTMLElement;
      if (el.children.length > 0) continue;
      if (!el.textContent?.trim()) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (el.closest(':disabled')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (Number(style.opacity) === 0) continue;
      const colour = parse(style.color);
      const background = backgroundOf(el);
      const size = parseFloat(style.fontSize);
      const weight = Number(style.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const required = large ? 3 : 4.5;
      const measured = ratio([colour[0], colour[1], colour[2]], background);
      if (measured < required - 0.05) {
        out.push(
          `${measured.toFixed(2)}:1 (needs ${required}) — "${el.textContent.trim().slice(0, 22)}" ${style.color} on rgb(${background.map((v) => Math.round(v)).join(',')})`,
        );
      }
    }
    return out.slice(0, 20);
  });
  expect(offenders).toEqual([]);
});
