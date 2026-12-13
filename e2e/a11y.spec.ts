import { expect, test } from '@playwright/test';

const VIEWPORTS = [320, 360, 375, 393, 430, 768, 1024, 1440];

/** Diagnostics first: a failure must name the viewport, the measured widths and
 *  each offender with its computed layout, so the cause is visible in CI. */
for (const width of VIEWPORTS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const measured = await page.evaluate(() => {
      const screenWidth = document.documentElement.clientWidth;
      const describe = (node: Element) => {
        const el = node as HTMLElement;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return [
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`,
          `rect ${Math.round(rect.left)}..${Math.round(rect.right)} (w ${Math.round(rect.width)})`,
          `css w ${style.width} min-w ${style.minWidth} max-w ${style.maxWidth}`,
          `pos ${style.position} transform ${style.transform}`,
          `parent ${el.parentElement?.tagName.toLowerCase()}.${String(el.parentElement?.className).slice(0, 30)}`,
        ].join(' ; ');
      };
      const wider = Array.from(document.querySelectorAll('body *'))
        .filter((node) => {
          const rect = (node as HTMLElement).getBoundingClientRect();
          return rect.width > 0 && rect.right > screenWidth + 1;
        })
        .slice(0, 3)
        .map(describe);
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: screenWidth,
        wider,
      };
    });
    expect(
      measured.scrollWidth - measured.clientWidth,
      `${width}px: scrollWidth=${measured.scrollWidth} clientWidth=${measured.clientWidth} :: ${measured.wider.join(' || ')}`,
    ).toBeLessThanOrEqual(1);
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
  expect(visible, JSON.stringify(focused)).toBe(true);
});

test('every text colour meets the WCAG 2.2 AA contrast ratio', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    type Triple = [number, number, number];
    // Every way Chromium reports a colour here: oklch() and oklab() from the
    // tokens, color(srgb ...) from a color-mix() produced by an `/80` opacity,
    // and plain rgb(). Reading any of them as black reports false failures.
    const parse = (value: string): [number, number, number, number] => {
      const text = value.trim();
      const toSrgb = (channel: number): number => {
        const clamped = Math.min(1, Math.max(0, channel));
        const encoded =
          clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
        return encoded * 255;
      };
      const fromOklab = (
        light: number,
        aAxis: number,
        bAxis: number,
        alpha: number,
      ): [number, number, number, number] => {
        const lPrime = light + 0.3963377774 * aAxis + 0.2158037573 * bAxis;
        const mPrime = light - 0.1055613458 * aAxis - 0.0638541728 * bAxis;
        const sPrime = light - 0.0894841775 * aAxis - 1.291485548 * bAxis;
        const l = lPrime ** 3;
        const m = mPrime ** 3;
        const s = sPrime ** 3;
        return [
          toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
          toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
          toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
          Number.isFinite(alpha) ? alpha : 1,
        ];
      };
      const partsOf = (argument: string) => argument.split(/[\s/]+/).filter(Boolean);
      const alphaOf = (parts: string[]): number => {
        const alpha = parseFloat(parts[3] ?? '1');
        return Number.isFinite(alpha) ? alpha : 1;
      };

      const oklch = /oklch\(([^)]+)\)/.exec(text);
      if (oklch) {
        const parts = partsOf(oklch[1]);
        const light = parseFloat(parts[0] ?? '0');
        const chroma = parseFloat(parts[1] ?? '0');
        const rad = (parseFloat(parts[2] ?? '0') * Math.PI) / 180;
        return fromOklab(light, chroma * Math.cos(rad), chroma * Math.sin(rad), alphaOf(parts));
      }
      const oklab = /oklab\(([^)]+)\)/.exec(text);
      if (oklab) {
        const parts = partsOf(oklab[1]);
        return fromOklab(
          parseFloat(parts[0] ?? '0'),
          parseFloat(parts[1] ?? '0'),
          parseFloat(parts[2] ?? '0'),
          alphaOf(parts),
        );
      }
      const srgb = /color\(\s*srgb\s+([^)]+)\)/.exec(text);
      if (srgb) {
        const parts = partsOf(srgb[1]);
        const channel = (index: number): number => {
          const value = parseFloat(parts[index] ?? '0');
          return Number.isFinite(value) ? Math.min(255, Math.max(0, value * 255)) : 0;
        };
        return [channel(0), channel(1), channel(2), alphaOf(parts)];
      }
      const match = /rgba?\(([^)]+)\)/.exec(text);
      if (!match) return [0, 0, 0, 0];
      const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    const composite = (top: [number, number, number, number], bottom: Triple): Triple => {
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
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        result = composite(layers[index], result);
      }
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
          `${measured.toFixed(2)}:1 (needs ${required}, ${large ? 'large' : 'normal'} ${size}px) — "${el.textContent.trim().slice(0, 24)}" ${style.color} on rgb(${background.map((v) => Math.round(v)).join(',')}) <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 40)}">`,
        );
      }
    }
    return out.slice(0, 20);
  });
  expect(offenders).toEqual([]);
});
