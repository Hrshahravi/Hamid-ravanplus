import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * Records a continuous first-person walk through the real clinic:
 * lobby -> corridor -> approach the first door -> open it -> enter -> Noor ->
 * walk to the visitor chair -> sit down -> start the consultation.
 *
 * It drives the same keyboard and mouse input a visitor uses and never calls
 * the debug pose hook for movement. It runs in Chromium with software WebGL on
 * GitHub Actions, so it is evidence of the flow and the rendered world, not a
 * claim about physical-device frame rate.
 */

const base = process.env.CLINIC_URL || 'http://127.0.0.1:4173/';
const outDir = 'clinic-walkthrough';
fs.mkdirSync(path.join(outDir, 'video'), { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  recordVideo: { dir: path.join(outDir, 'video'), size: { width: 1280, height: 800 } },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});

const notes = [];
const log = (message) => {
  notes.push(`${new Date().toISOString()} ${message}`);
  console.log(message);
};

const state = () =>
  page.evaluate(() => {
    const hook = window.__RAVANPLUS_CLINIC__;
    return hook && typeof hook.state === 'function' ? hook.state() : null;
  });

async function scrollScene() {
  await page.evaluate(() => {
    const scene = document.querySelector('[data-testid="clinic-scene"]');
    scene?.scrollIntoView({ block: 'center' });
  });
}

async function shot(name) {
  const scene = page.locator('[data-testid="clinic-scene"]');
  await scrollScene();
  await page.waitForTimeout(250);
  await scene.screenshot({ path: path.join(outDir, `${name}.jpg`), type: 'jpeg', quality: 82 });
}

async function holdUntil(key, predicate, timeoutMs) {
  await page.keyboard.down(key);
  const started = Date.now();
  try {
    while (Date.now() - started < timeoutMs) {
      const current = await state();
      if (current && predicate(current)) return current;
      await page.waitForTimeout(220);
    }
    throw new Error(`Timed out holding ${key}`);
  } finally {
    await page.keyboard.up(key);
  }
}

async function clickWithFallback(testId) {
  const clicked = await page.evaluate((id) => {
    const element = document.querySelector(`[data-testid="${id}"]`);
    if (!(element instanceof HTMLElement)) return false;
    element.click();
    return true;
  }, testId);
  if (!clicked) throw new Error(`button ${testId} was not on screen`);
}

async function lookAt(targetX, targetZ) {
  const current = await state();
  const dx = targetX - current.x;
  const dz = targetZ - current.z;
  const desired = Math.atan2(-dx, -dz);
  let delta = desired - current.yaw;
  delta = Math.atan2(Math.sin(delta), Math.cos(delta));
  // Drag-to-look uses 0.0027 rad per CSS pixel; dragging right decreases yaw.
  const pixels = -delta / 0.0027;
  const sceneBoxNow = await page.locator('[data-testid="clinic-scene"]').boundingBox();
  const cxp = sceneBoxNow.x + sceneBoxNow.width / 2;
  const cyp = sceneBoxNow.y + sceneBoxNow.height / 2;
  const half = Math.max(-420, Math.min(420, pixels / 2));
  await page.mouse.move(cxp - half, cyp);
  await page.mouse.down();
  await page.mouse.move(cxp + half, cyp, { steps: 20 });
  await page.mouse.up();
  await page.evaluate(() => {
    if (document.pointerLockElement) document.exitPointerLock?.();
  });
  await page.waitForTimeout(350);
}

let videoPath = null;
try {
  await page.goto(`${base}#/rooms`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-testid="clinic-scene"]', { timeout: 90000 });
  await page.waitForFunction(() => Boolean(window.__RAVANPLUS_CLINIC__), undefined, { timeout: 60000 });
  await page.waitForTimeout(5200);
  await scrollScene();
  await page.waitForTimeout(1200);
  log(`start ${JSON.stringify(await state())}`);
  await shot('01-lobby');

  // Walk from reception into the corridor.
  await holdUntil('w', (current) => current.zone === 'corridor' && Number(current.z) <= 11.35, 45000);
  await page.waitForTimeout(900);
  log(`corridor ${JSON.stringify(await state())}`);
  await shot('02-corridor');

  // Turn to face the first door on the left with the mouse (drag-to-look).
  const sceneBox = await page.locator('[data-testid="clinic-scene"]').boundingBox();
  const centreX = sceneBox.x + sceneBox.width / 2;
  const centreY = sceneBox.y + sceneBox.height / 2;
  await page.mouse.move(centreX + 240, centreY);
  await page.mouse.down();
  await page.mouse.move(centreX - 340, centreY, { steps: 16 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  log(`turned ${JSON.stringify(await state())}`);

  // Approach until the contextual door prompt appears.
  await page.keyboard.down('w');
  const approachStart = Date.now();
  let promptVisible = false;
  while (Date.now() - approachStart < 35000) {
    if (await page.getByTestId('clinic-door-prompt').isVisible().catch(() => false)) {
      promptVisible = true;
      break;
    }
    await page.waitForTimeout(220);
  }
  await page.keyboard.up('w');
  if (!promptVisible) throw new Error('door prompt did not appear');
  await page.waitForTimeout(700);
  log(`at door ${JSON.stringify(await state())}`);
  await shot('03-door-prompt');

  await page.keyboard.press('e');
  await page.waitForFunction(
    () => {
      const hook = window.__RAVANPLUS_CLINIC__;
      if (!hook) return false;
      const current = hook.state();
      return ((current && current.doors && current.doors['child-adolescent']?.progress) || 0) > 0.82;
    },
    undefined,
    { timeout: 30000 },
  );
  await page.waitForTimeout(900);
  log(`door open ${JSON.stringify(await state())}`);
  await shot('04-door-open');

  await holdUntil(
    'w',
    (current) => current.roomId === 'child-adolescent' && Number(current.x) < -4.6,
    45000,
  );
  await page.waitForTimeout(2200);
  log(`inside ${JSON.stringify(await state())}`);
  await shot('05-room-noor');

  // Walk up to the visitor chair along the clear north aisle, then turn in.
  await holdUntil(
    'w',
    (current) => current.roomId === 'child-adolescent' && Number(current.x) < -8.35,
    30000,
  );
  await page.waitForTimeout(400);
  await lookAt(-8.6, 8.8);
  await page.keyboard.down('w');
  const seatStart = Date.now();
  let seatPrompt = false;
  while (Date.now() - seatStart < 30000) {
    if (await page.getByTestId('visitor-seat-prompt').isVisible().catch(() => false)) {
      seatPrompt = true;
      break;
    }
    await page.waitForTimeout(220);
  }
  await page.keyboard.up('w');
  if (!seatPrompt) throw new Error('visitor seat prompt did not appear');
  await page.waitForTimeout(700);
  log(`at visitor chair ${JSON.stringify(await state())}`);
  await shot('06-visitor-seat-prompt');

  // Sit down in the chair and let the camera settle.
  await clickWithFallback('visitor-sit');
  await page.waitForFunction(
    () => {
      const hook = window.__RAVANPLUS_CLINIC__;
      return Boolean(hook && hook.state().seatPhase === 'seated');
    },
    undefined,
    { timeout: 15000 },
  );
  await page.waitForTimeout(900);
  log(`seated ${JSON.stringify(await state())}`);
  await shot('07-seated-consultation');

  // Start the consultation through the existing room chat.
  await clickWithFallback('visitor-talk');
  await page.waitForFunction(() => window.location.hash.includes('/chat/child-adolescent'), undefined, {
    timeout: 15000,
  });
  await page.getByTestId('chat-room-title').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(900);
  log(`consultation opened ${await page.evaluate(() => window.location.hash)}`);
  await page.screenshot({ path: path.join(outDir, '08-consultation-started.jpg'), type: 'jpeg', quality: 82 });

  fs.writeFileSync(
    path.join(outDir, 'walk-notes.txt'),
    `${notes.join('\n')}\nerrors:\n${errors.join('\n') || '(none)'}\n`,
  );
} catch (error) {
  fs.writeFileSync(
    path.join(outDir, 'walk-notes.txt'),
    `${notes.join('\n')}\nerrors:\n${errors.join('\n') || '(none)'}\nfailure: ${String(error)}\n`,
  );
  throw error;
} finally {
  const video = page.video();
  await context.close();
  try {
    const saved = video ? await video.path() : null;
    if (saved && fs.existsSync(saved)) {
      const target = path.join(outDir, 'clinic-walk.webm');
      fs.copyFileSync(saved, target);
      videoPath = target;
      log(`video ${target} (${Math.round(fs.statSync(target).size / 1024)} KB)`);
    } else {
      log('video not available');
    }
  } catch (error) {
    log(`video copy failed: ${String(error)}`);
  }
  try {
    fs.rmSync(path.join(outDir, 'video'), { recursive: true, force: true });
  } catch {
    // leave the raw recording if it cannot be removed
  }
  await browser.close();
}

if (!videoPath) {
  console.log('recording finished without a video file; frames and notes are still in clinic-walkthrough');
}
