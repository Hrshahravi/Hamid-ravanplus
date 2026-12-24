import { chromium } from '@playwright/test';
import fs from 'node:fs';

/*
 * Automated, headless FPS probe for the premium Noor.
 *
 * This runs in Chromium with software WebGL (SwiftShader) in GitHub Actions. It
 * is not a substitute for a physical iPhone, iPad or Android device; it exists
 * so the repository records a reproducible measurement next to the automated
 * browser checks, and states the renderer it actually used. It also records
 * the canvas resolution after the adaptive quality watcher has settled.
 */
const base = process.env.NOOR_URL || 'http://127.0.0.1:4173/';
const report = {
  measuredAt: new Date().toISOString(),
  environment: 'GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless reported otherwise',
  physicalDevice: false,
  targetFrameRates: { midRange: 30, flagship: 45 },
  pages: [],
};

const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ],
});

async function measure(name, viewport, hash, selector) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 600 ? 2 : 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${base}#${hash}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector(selector, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const result = await page.evaluate(async () => {
    const start = performance.now();
    let frames = 0;
    let last = performance.now();
    const deltas = [];
    await new Promise((resolve) => {
      const tick = (now) => {
        if (frames > 0) deltas.push(now - last);
        last = now;
        frames += 1;
        if (now - start >= 5000) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    deltas.sort((a, b) => a - b);
    const avg = deltas.reduce((sum, delta) => sum + delta, 0) / Math.max(1, deltas.length);
    const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? avg;
    const canvas = document.querySelector('canvas');
    const gl = canvas ? canvas.getContext('webgl2') || canvas.getContext('webgl') : null;
    const debug = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    const memory = performance.memory
      ? {
          usedJSHeapMB: Math.round((performance.memory.usedJSHeapSize || 0) / 1048576),
          totalJSHeapMB: Math.round((performance.memory.totalJSHeapSize || 0) / 1048576),
        }
      : null;
    return {
      frames,
      seconds: 5,
      fps: Math.round((frames / 5) * 10) / 10,
      avgFrameMs: Math.round(avg * 10) / 10,
      p95FrameMs: Math.round(p95 * 10) / 10,
      renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
      deviceMemory: navigator.deviceMemory ?? null,
      hardwareConcurrency: navigator.hardwareConcurrency ?? null,
      nodeLevel: window.__RAVANPLUS_NOOR__?.level ?? null,
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
      memory,
    };
  });
  report.pages.push({ name, viewport, hash, ...result, errors });
  await context.close();
}

try {
  await measure('chat-mobile-390x844', { width: 390, height: 844 }, '/chat', '[data-testid="doctor-hologram"][data-avatar-ready="true"]');
  await measure('chat-desktop-1280x800', { width: 1280, height: 800 }, '/chat', '[data-testid="doctor-hologram"][data-avatar-ready="true"]');
  await measure('consult-mobile-390x844', { width: 390, height: 844 }, '/consult', '[data-testid="consult-avatar"][data-avatar-ready="true"]');
} finally {
  await browser.close();
}

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/noor-performance-report.json', `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
