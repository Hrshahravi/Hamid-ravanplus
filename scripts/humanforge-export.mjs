/*
 * GitHub Actions runner for scripts/humanforge-page.mjs.
 *
 * Serves the repository with Python's static server, opens the export page in
 * headless Chromium (SwiftShader WebGL), waits for the GLB and the preview
 * renders, and writes them into public/models and docs. No secret, account or
 * paid service is used.
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const port = 4174;
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
  cwd: root,
  stdio: 'ignore',
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/scripts/humanforge-export-page.html`);
      if (response.ok) break;
    } catch {
      // server still starting
    }
    await sleep(250);
  }

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
  const page = await browser.newPage();
  page.on('console', (message) => console.log(`[page ${message.type()}] ${message.text()}`));
  page.on('pageerror', (error) => console.error('[pageerror]', error.message));
  await page.goto(`http://127.0.0.1:${port}/scripts/humanforge-export-page.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__NOOR_HF__), undefined, { timeout: 300_000 });
  const result = await page.evaluate(() => window.__NOOR_HF__);
  await browser.close();

  if (result.error) {
    throw new Error(`HumanForge export failed:\n${result.error}`);
  }

  const glb = Buffer.from(result.glb, 'base64');
  mkdirSync(path.join(root, 'public/models'), { recursive: true });
  mkdirSync(path.join(root, 'docs'), { recursive: true });
  writeFileSync(path.join(root, 'public/models/ravanplus-noor-hf.glb'), glb);
  for (const [name, dataUrl] of Object.entries(result.previews ?? {})) {
    const base64 = String(dataUrl).split(',')[1] ?? '';
    writeFileSync(path.join(root, `docs/noor-hf-${name}.png`), Buffer.from(base64, 'base64'));
  }
  const report = {
    generatedAt: new Date().toISOString(),
    ...result.info,
    glbBytes: glb.byteLength,
    previews: Object.keys(result.previews ?? {}).map((name) => `docs/noor-hf-${name}.png`),
  };
  writeFileSync(
    path.join(root, 'docs/noor-humanforge-build-report.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(
    `Wrote public/models/ravanplus-noor-hf.glb (${glb.byteLength} bytes, ${result.info.triangles} triangles, ${result.info.expressionNames.length} expressions, ${result.info.boneNames.length} bones)`,
  );
  console.log('Expressions:', result.info.expressionNames.join(', '));
  console.log('Bones:', result.info.boneNames.join(', '));
  console.log('Meshes:', result.info.meshNames.join(', '));
  console.log('Materials:', result.info.materials.join(', '));
} finally {
  server.kill('SIGTERM');
}
