import { chromium } from '@playwright/test';
import fs from 'node:fs';

/*
 * Automated headless performance probe for the 3D clinic.
 *
 * It runs in Chromium with software WebGL (SwiftShader) in GitHub Actions and
 * records the renderer it actually used: this is reproducible CI evidence, not
 * a claim about a physical phone. Every scenario the Phase 3 brief asks for is
 * sampled separately: lobby, corridor, door opening/closing, entering and
 * leaving each of the eight rooms (including Noor's idle animation), sitting in
 * each visitor chair, and the left/right mobile joystick states.
 *
 * Each sample reports average FPS, p95/p99/worst frame time, draw calls,
 * triangles, geometries, textures, shader programs, memory and canvas size.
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
const SLOT_Z = {
  'child-adolescent': 8.75,
  'clinical-psychology': 0.25,
  'individual-therapy': -8.25,
  'couples-family': -16.75,
  'sex-therapy': 8.75,
  'anxiety-stress': 0.25,
  'trauma-grief': -8.25,
  addiction: -16.75,
};

const report = {
  measuredAt: new Date().toISOString(),
  environment:
    'GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless a row reports another renderer',
  physicalDevice: false,
  softwareRenderer: true,
  disclaimer:
    'SwiftShader/headless numbers are CPU software rasterisation; they are not physical mobile GPU performance certification.',
  targetFrameRates: { mobile: 30, highEndMobile: 60, desktop: 60 },
  loading: [],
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
  { name: 'mobile-390x844', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, mobile: true },
  { name: 'desktop-1280x800', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, mobile: false },
];

async function measure(page, label, viewportName, durationMs, drive = null) {
  return page.evaluate(
    async ({ label, viewportName, durationMs, drive }) => {
      const hook = window.__RAVANPLUS_CLINIC__;
      if (drive === 'walkLook') {
        hook.setPose({ x: 0, z: 11, yaw: 0, pitch: 0 });
        hook.setStick(0, 1);
      } else if (drive === 'lobbyLook') {
        hook.setPose({ x: 0, z: 18.6, yaw: 0, pitch: 0 });
        hook.setStick(0, 0);
      } else if (hook) {
        hook.setStick(0, 0);
      }
      const start = performance.now();
      let frames = 0;
      let last = start;
      const deltas = [];
      await new Promise((resolve) => {
        const tick = (now) => {
          if (frames > 0) deltas.push(now - last);
          last = now;
          frames += 1;
          if (hook && drive === 'walkLook') {
            hook.look(Math.sin((now - start) / 520) * 1.15, Math.sin((now - start) / 900) * 0.2);
          } else if (hook && drive === 'lobbyLook') {
            hook.look(Math.sin((now - start) / 400) * 2.6, Math.sin((now - start) / 1100) * 0.35);
          }
          if (now - start >= durationMs) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      if (hook) hook.setStick(0, 0);
      deltas.sort((a, b) => a - b);
      const seconds = (performance.now() - start) / 1000;
      const avg = deltas.reduce((sum, delta) => sum + delta, 0) / Math.max(1, deltas.length);
      const p50 = deltas[Math.floor(deltas.length * 0.5)] ?? avg;
      const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? avg;
      const p99 = deltas[Math.floor(deltas.length * 0.99)] ?? avg;
      const max = deltas[deltas.length - 1] ?? avg;
      let variance = 0;
      for (const delta of deltas) variance += (delta - avg) * (delta - avg);
      const stdDev = deltas.length > 0 ? Math.sqrt(variance / deltas.length) : 0;
      const within16 = deltas.length > 0 ? (deltas.filter((d) => d <= 16.7).length / deltas.length) * 100 : 0;
      const within33 = deltas.length > 0 ? (deltas.filter((d) => d <= 33.3).length / deltas.length) * 100 : 0;
      const onePercentLowFps = p99 > 0 ? 1000 / p99 : 0;
      const canvas = document.querySelector('[data-testid="clinic-scene"] canvas');
      const gl = canvas ? canvas.getContext('webgl2') || canvas.getContext('webgl') : null;
      const debug = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      const snapshot = hook && typeof hook.snapshot === 'function' ? hook.snapshot() : null;
      const state = hook && typeof hook.state === 'function' ? hook.state() : null;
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
        onePercentLowFps: Math.round(onePercentLowFps * 10) / 10,
        avgFrameMs: Math.round(avg * 10) / 10,
        p50FrameMs: Math.round(p50 * 10) / 10,
        p95FrameMs: Math.round(p95 * 10) / 10,
        p99FrameMs: Math.round(p99 * 10) / 10,
        maxFrameMs: Math.round(max * 10) / 10,
        stdDevFrameMs: Math.round(stdDev * 10) / 10,
        within16msPct: Math.round(within16 * 10) / 10,
        within33msPct: Math.round(within33 * 10) / 10,
        frames,
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
        canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
        scene: snapshot,
        seat: state
          ? {
              seatPhase: state.seatPhase,
              seatedRoomId: state.seatedRoomId,
              hand: state.hand,
              roomId: state.roomId,
              zone: state.zone,
            }
          : null,
        deviceMemory: navigator.deviceMemory ?? null,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
        memory,
      };
    },
    { label, viewportName, durationMs, drive },
  );
}

async function callHook(page, name, ...args) {
  return page.evaluate(
    ({ name, args }) => {
      const hook = window.__RAVANPLUS_CLINIC__;
      if (!hook || typeof hook[name] !== 'function') return null;
      return hook[name](...args);
    },
    { name, args },
  );
}

try {
  for (const { name, viewport, deviceScaleFactor, mobile } of VIEWPORTS) {
    const context = await browser.newContext({ viewport, deviceScaleFactor });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.stack || error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });
    const loadStarted = Date.now();
    await page.goto(`${base}#/rooms`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('[data-testid="clinic-scene"]', { timeout: 90000 });
    await page.waitForFunction(
      () =>
        window.__RAVANPLUS_CLINIC__ &&
        typeof window.__RAVANPLUS_CLINIC__.visitRoom === 'function' &&
        typeof window.__RAVANPLUS_CLINIC__.sitRoom === 'function',
      undefined,
      { timeout: 45000 },
    );
    const loadingMs = Date.now() - loadStarted;
    report.loading.push({ viewport: name, loadingMs });
    await page.waitForTimeout(3500);

    report.views.push({
      ...(await measure(page, 'lobby', name, 3000)),
      loadingMs,
      errors: [...errors],
    });
    report.views.push({
      ...(await measure(page, 'lobby:rotate-look', name, 2200, 'lobbyLook')),
      loadingMs: null,
      errors: [...errors],
    });

    // Full corridor: sample three points, steady middle and continuous motion.
    await callHook(page, 'setPose', { x: 0, z: 11, yaw: 0, pitch: 0 });
    await page.waitForTimeout(1800);
    report.views.push({ ...(await measure(page, 'corridor:north', name, 1600)), loadingMs: null, errors: [...errors] });
    await callHook(page, 'setPose', { x: 0, z: 0, yaw: 0, pitch: 0 });
    await page.waitForTimeout(1800);
    report.views.push({ ...(await measure(page, 'corridor:middle', name, 2400)), loadingMs: null, errors: [...errors] });
    await callHook(page, 'setPose', { x: 0, z: -14, yaw: 0, pitch: 0 });
    await page.waitForTimeout(1800);
    report.views.push({ ...(await measure(page, 'corridor:south', name, 1600)), loadingMs: null, errors: [...errors] });
    report.views.push({
      ...(await measure(page, 'corridor:move-look', name, 2400, 'walkLook')),
      loadingMs: null,
      errors: [...errors],
    });

    // Door opening and closing animation.
    await callHook(page, 'setPose', { x: -2.45, z: 10.95, yaw: Math.PI / 2, pitch: 0 });
    await page.waitForTimeout(1200);
    await callHook(page, 'toggleDoor', 'child-adolescent', true);
    report.views.push({ ...(await measure(page, 'door:open-animation', name, 1000)), loadingMs: null, errors: [...errors] });
    await callHook(page, 'toggleDoor', 'child-adolescent', true);
    report.views.push({ ...(await measure(page, 'door:close-animation', name, 1000)), loadingMs: null, errors: [...errors] });

    // Mobile joystick side states (rendering cost of each control layout).
    if (mobile) {
      await callHook(page, 'setPose', { x: 0, z: 18.6, yaw: 0, pitch: 0 });
      await callHook(page, 'setHand', 'left');
      await page.waitForTimeout(800);
      report.views.push({ ...(await measure(page, 'controls:left-hand', name, 1600)), loadingMs: null, errors: [...errors] });
      await callHook(page, 'setHand', 'right');
      await page.waitForTimeout(800);
      report.views.push({ ...(await measure(page, 'controls:right-hand', name, 1600)), loadingMs: null, errors: [...errors] });
    }

    for (const id of ROOM_IDS) {
      // Entering from the corridor: includes the mount/first-frame spike.
      await callHook(page, 'setPose', { x: 0, z: SLOT_Z[id], yaw: 0, pitch: 0 });
      await page.waitForTimeout(1200);
      await callHook(page, 'visitRoom', id);
      const enter = await measure(page, `enter:${id}`, name, 1000);
      report.views.push({ ...enter, loadingMs: null, errors: [...errors] });

      // Steady inside the room with Noor's idle animation running.
      await page.waitForTimeout(1800);
      const steady = await measure(page, `room:${id}`, name, 2400);
      report.views.push({ ...steady, loadingMs: null, errors: [...errors] });

      // Sitting down in the visitor chair, then the settled seated consultation.
      await callHook(page, 'sitRoom', id);
      await page.waitForFunction(
        () => {
          const hook = window.__RAVANPLUS_CLINIC__;
          return Boolean(hook && hook.state().seatPhase === 'seated');
        },
        undefined,
        { timeout: 20000 },
      );
      const seated = await measure(page, `seated:${id}`, name, 2000);
      report.views.push({ ...seated, loadingMs: null, errors: [...errors] });
      await callHook(page, 'stand');
      await page.waitForFunction(
        () => {
          const hook = window.__RAVANPLUS_CLINIC__;
          return Boolean(hook && hook.state().seatPhase === 'standing');
        },
        undefined,
        { timeout: 20000 },
      );
      await page.waitForTimeout(500);

      // Leaving the room back to the corridor: captures the unmount side.
      await callHook(page, 'setPose', { x: 0, z: SLOT_Z[id], yaw: 0, pitch: 0 });
      const leave = await measure(page, `leave:${id}`, name, 1000);
      report.views.push({ ...leave, loadingMs: null, errors: [...errors] });
      await page.waitForTimeout(500);
    }

    await page.screenshot({ path: `docs/clinic-performance-${name}.png`, type: 'png' }).catch(() => undefined);
    await context.close();
  }
} finally {
  await browser.close();
}

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/clinic-performance-report.json', `${JSON.stringify(report, null, 2)}\n`, 'utf8');

const summaryLines = [
  '# Clinic performance measurement summary',
  '',
  `Measured: ${report.measuredAt}`,
  `Environment: ${report.environment}`,
  `Physical device: ${report.physicalDevice ? 'yes' : 'no'} (SwiftShader/headless is not physical mobile GPU certification)`,
  '',
  '| Viewport | Scenario | FPS | 1% low FPS | Avg ms | p50 ms | p95 ms | p99 ms | Max ms | Std dev ms | <=16.7ms % | <=33.3ms % | Frames | Calls | Triangles | Textures | Profile | Seat phase | Errors |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
];
for (const view of report.views) {
  const scene = view.scene || {};
  summaryLines.push(
    `| ${view.viewport} | ${view.view} | ${view.fps} | ${view.onePercentLowFps ?? '?'} | ${view.avgFrameMs} | ${view.p50FrameMs ?? '?'} | ${view.p95FrameMs} | ${view.p99FrameMs} | ${view.maxFrameMs} | ${view.stdDevFrameMs ?? '?'} | ${view.within16msPct ?? '?'} | ${view.within33msPct ?? '?'} | ${view.frames} | ${scene.calls ?? '?'} | ${scene.triangles ?? '?'} | ${scene.textures ?? '?'} | ${scene.profile ?? '?'} | ${view.seat?.seatPhase ?? '?'} | ${view.errors.length} |`,
  );
}
summaryLines.push('', '## Initial loading');
for (const load of report.loading) summaryLines.push(`- ${load.viewport}: ${load.loadingMs} ms`);
fs.writeFileSync('docs/clinic-performance-summary.md', `${summaryLines.join('\n')}\n`, 'utf8');

for (const view of report.views) {
  const scene = view.scene || {};
  console.log(
    `${view.viewport} ${view.view} · ${view.fps} fps · ${view.avgFrameMs} ms avg · p95 ${view.p95FrameMs} · p99 ${view.p99FrameMs} · max ${view.maxFrameMs} · calls ${scene.calls ?? '?'} · tris ${scene.triangles ?? '?'} · tex ${scene.textures ?? '?'} · profile ${scene.profile ?? '?'}${view.errors.length ? ` · errors ${view.errors.length}` : ''}`,
  );
}
for (const load of report.loading) console.log(`loading ${load.viewport}: ${load.loadingMs} ms`);
