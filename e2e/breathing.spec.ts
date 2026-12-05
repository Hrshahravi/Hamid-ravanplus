import { expect, test } from '@playwright/test';

const readScale = async (page: import('@playwright/test').Page): Promise<number> => {
  const raw = await page
    .getByTestId('breathing-orb-scale')
    .evaluate((el) => (el as HTMLElement).style.transform);
  const match = /scale\(([\d.]+)\)/.exec(raw);
  return match ? Number(match[1]) : Number.NaN;
};

test('one 4-2-6 clock drives the orb, and a hidden tab freezes it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  const orbButton = page.getByTestId('breathing-orb-button');
  await expect(orbButton).toBeVisible();
  await orbButton.click();
  await expect(orbButton).toHaveAttribute('aria-pressed', 'true');

  const phases = new Set<string>();
  const scales: number[] = [];
  for (let i = 0; i < 26; i += 1) {
    phases.add((await page.getByTestId('breathing-phase').innerText()).trim());
    scales.push(await readScale(page));
    await page.waitForTimeout(500);
  }

  // All three phases must appear, and the scale must really grow and shrink.
  expect(phases.has('Inhale')).toBe(true);
  expect(phases.has('Hold')).toBe(true);
  expect(phases.has('Exhale')).toBe(true);
  expect(Math.max(...scales)).toBeGreaterThan(1.12);
  expect(Math.min(...scales)).toBeLessThan(1.06);

  // Hiding the tab must pause the shared clock instead of jumping forward.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(400);
  const hiddenStart = await readScale(page);
  await page.waitForTimeout(1600);
  const hiddenEnd = await readScale(page);
  expect(Math.abs(hiddenEnd - hiddenStart)).toBeLessThan(0.005);

  // Coming back must resume from where it stopped, not from the wall clock.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(700);
  const resumed = await readScale(page);
  expect(Math.abs(resumed - hiddenEnd)).toBeLessThan(0.06);

  await orbButton.click();
  await expect(orbButton).toHaveAttribute('aria-pressed', 'false');

  expect(errors).toEqual([]);
});
