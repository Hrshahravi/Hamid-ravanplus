import { expect, test } from '@playwright/test';

/**
 * Real measurements in headless Chromium. The numbers depend on the CI machine,
 * so the assertions only guard sanity and direction; the values are printed to
 * the job log and attached as annotations instead of being claimed as targets.
 */
test('records frame pacing and the canvas render scale', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('daily-check-in')).toBeVisible();

  const stats = await page.evaluate(
    () =>
      new Promise<{ samples: number; averageFps: number; p99FrameMs: number; worstMs: number }>(
        (resolve) => {
          const frames: number[] = [];
          let previous = performance.now();
          const start = previous;
          const step = (now: number) => {
            frames.push(now - previous);
            previous = now;
            if (now - start < 2000) {
              requestAnimationFrame(step);
              return;
            }
            const sorted = [...frames].sort((a, b) => a - b);
            const total = sorted.reduce((sum, value) => sum + value, 0);
            const index = Math.max(0, Math.floor(sorted.length * 0.99) - 1);
            resolve({
              samples: sorted.length,
              averageFps: 1000 / (total / sorted.length),
              p99FrameMs: sorted[index] ?? 0,
              worstMs: sorted[sorted.length - 1] ?? 0,
            });
          };
          requestAnimationFrame(step);
        },
      ),
  );

  console.log(
    `[perf] samples=${stats.samples} avgFps=${stats.averageFps.toFixed(1)} p99FrameMs=${stats.p99FrameMs.toFixed(1)} worstMs=${stats.worstMs.toFixed(1)}`,
  );
  test.info().annotations.push({
    type: 'frame-pacing',
    description: `samples=${stats.samples} avgFps=${stats.averageFps.toFixed(1)} p99=${stats.p99FrameMs.toFixed(1)}ms`,
  });

  // Sanity only: a headless runner must still paint frames.
  expect(stats.samples).toBeGreaterThan(10);
  expect(stats.averageFps).toBeGreaterThan(5);
});

test('mounts at most one 3D canvas and never renders below its css size', async ({ page }) => {
  await page.goto('/');
  const canvas = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('canvas'));
    if (nodes.length === 0) return null;
    const first = nodes[0];
    const rect = first.getBoundingClientRect();
    return {
      count: nodes.length,
      backingWidth: first.width,
      cssWidth: Math.round(rect.width),
      backingHeight: first.height,
      cssHeight: Math.round(rect.height),
    };
  });

  if (!canvas) {
    test.info().annotations.push({
      type: 'webgl',
      description: 'no canvas in this environment, the 2D fallback is in use',
    });
    return;
  }

  console.log(
    `[perf] canvases=${canvas.count} backing=${canvas.backingWidth}x${canvas.backingHeight} css=${canvas.cssWidth}x${canvas.cssHeight}`,
  );
  expect(canvas.count).toBe(1);
  expect(canvas.backingWidth).toBeGreaterThanOrEqual(canvas.cssWidth);
});

test('heavy CPU load may lower the render scale but never raises it', async ({ page, context }) => {
  await page.goto('/');
  // The 3D canvas is lazy, so wait until it has mounted and its size settled.
  await page.waitForSelector('canvas', { timeout: 5000 }).catch(() => null);
  await page.waitForTimeout(1500);
  const readBacking = async () =>
    page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return canvas ? canvas.width : null;
    });

  const before = await readBacking();
  if (before === null) {
    test.info().annotations.push({
      type: 'webgl',
      description: 'no canvas, adaptive quality cannot be measured here',
    });
    return;
  }

  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await page.waitForTimeout(7000);
  const after = await readBacking();
  await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  console.log(`[perf] backing width before=${before} after=${after}`);
  test.info().annotations.push({
    type: 'adaptive-quality',
    description: `backing width before=${before} after=${after} under 8x cpu throttling`,
  });

  expect(after).not.toBeNull();
  expect(after as number).toBeLessThanOrEqual(before);
});
