import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/*
 * Records a continuous first-person walk through the real clinic:
 * lobby -> corridor -> approach the first door -> open it -> enter -> Noor.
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
    (current) => current.roomId === 'child-adolescent' && Number(current.x) < -4.5,
    45000,
  );
  await page.waitForTimeout(3200);
  log(`inside ${JSON.stringify(await state())}`);
  await shot('05-room-noor');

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
