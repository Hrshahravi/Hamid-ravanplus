import { chromium } from '@playwright/test';
import fs from 'node:fs';

/*
 * Automated, headless FPS and GPU-cost probe for the 3D clinic.
 *
 * It runs in Chromium with software WebGL (SwiftShader) in GitHub Actions and
 * records the renderer it actually used: this is reproducible CI evidence, not
 * a claim about a physical phone. It measures the corridor and each of the
 * eight rooms at a phone viewport (390x844, DPR 2) and a desktop viewport
 * (1280x800, DPR 1), including frame rate, canvas resolution, draw calls,
 * triangles, geometry/texture counts and JS heap when the browser exposes it.
 */
const base = process.env.CLINIC_URL || 'http://127.0.0.1:4173/';
const ROOM_IDS = [
  'child-adolescent',
  'clinical-psychology',
  'individual-therapy',
  'couples-family',
  'sex-therapy',
  'anxiety-stress',
  'trauma-grief',
  'addiction',
];

const report = {
  measuredAt: new Date().toISOString(),
  environment: 'GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless reported otherwise',
  physicalDevice: false,
  targetFrameRates: { mobileBalanced: 30, desktopHigh: 45 },
  views: [],
};

const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ],
});

const VIEWPORTS = [
  { name: 'mobile-390x844', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
  { name: 'desktop-1280x800', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
];

async function measure(page, label, viewportName) {
  return page.evaluate(
    async ({ label, viewportName }) => {
      const start = performance.now();
      let frames = 0;
      let last = performance.now();
      const deltas = [];
      await new Promise((resolve) => {
        const tick = (now) => {
          if (frames > 0) deltas.push(now - last);
          last = now;
          frames += 1;
          if (now - start >= 4000) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      deltas.sort((a, b) => a - b);
      const seconds = (performance.now() - start) / 1000;
      const avg = deltas.reduce((sum, delta) => sum + delta, 0) / Math.max(1, deltas.length);
      const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? avg;
      const canvas = document.querySelector('[data-testid="clinic-scene"] canvas');
      const gl = canvas ? canvas.getContext('webgl2') || canvas.getContext('webgl') : null;
      const debug = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      const hook = window.__RAVANPLUS_CLINIC__;
      const snapshot = hook && typeof hook.snapshot === 'function' ? hook.snapshot() : null;
      const memory = performance.memory
        ? {
            usedJSHeapMB: Math.round((performance.memory.usedJSHeapSize || 0) / 1048576),
            totalJSHeapMB: Math.round((performance.memory.totalJSHeapSize || 0) / 1048576),
          }
        : null;
      return {
        viewport: viewportName,
        view: label,
        fps: Math.round((frames / seconds) * 10) / 10,
        avgFrameMs: Math.round(avg * 10) / 10,
        p95FrameMs: Math.round(p95 * 10) / 10,
        frames,
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
        canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
        scene: snapshot,
        deviceMemory: navigator.deviceMemory ?? null,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
        memory,
      };
    },
    { label, viewportName },
  );
}

try {
  for (const { name, viewport, deviceScaleFactor } of VIEWPORTS) {
    const context = await browser.newContext({ viewport, deviceScaleFactor });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });
    const loadStarted = Date.now();
    await page.goto(`${base}#/rooms`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('[data-testid="clinic-scene"]', { timeout: 90000 });
    await page.waitForFunction(
      () => window.__RAVANPLUS_CLINIC__ && typeof window.__RAVANPLUS_CLINIC__.visitRoom === 'function',
      undefined,
      { timeout: 30000 },
    );
    const loadingMs = Date.now() - loadStarted;
    await page.waitForTimeout(4000);
    report.views.push({
      ...(await measure(page, 'lobby', name)),
      loadingMs,
      errors: [...errors],
    });
    await page.evaluate(() => window.__RAVANPLUS_CLINIC__.setPose({ x: 0, z: 6, yaw: 0, pitch: 0 }));
    await page.waitForTimeout(2600);
    report.views.push({
      ...(await measure(page, 'corridor', name)),
      loadingMs: null,
      errors: [...errors],
    });
    for (const id of ROOM_IDS) {
      await page.evaluate((roomId) => window.__RAVANPLUS_CLINIC__.visitRoom(roomId), id);
      await page.waitForTimeout(2600);
      report.views.push({
        ...(await measure(page, `room:${id}`, name)),
        loadingMs: null,
        errors: [...errors],
      });
    }
    await context.close();
  }
} finally {
  await browser.close();
}

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/clinic-performance-report.json', `${JSON.stringify(report, null, 2)}\n`, 'utf8');
for (const view of report.views) {
  const scene = view.scene || {};
  console.log(
    `${view.viewport} ${view.view} · ${view.fps} fps · ${view.avgFrameMs} ms avg · p95 ${view.p95FrameMs} ms · canvas ${view.canvas?.width ?? '?'}x${view.canvas?.height ?? '?'} · calls ${scene.calls ?? '?'} · tris ${scene.triangles ?? '?'} · textures ${scene.textures ?? '?'} · profiles ${scene.profile ?? '?'}${view.errors.length ? ` · errors ${view.errors.length}` : ''}`,
  );
}
console.log(`loading (${report.views[0]?.viewport}): ${report.views[0]?.loadingMs} ms`);
