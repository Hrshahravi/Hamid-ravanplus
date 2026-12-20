/*
 * The portrait enhancement pipeline.
 *
 * Runs on GitHub Actions (see .github/workflows/enhance-portraits.yml), because
 * this repository is built on a phone with no shell. Nothing here is generative:
 * no face is redrawn and no detail is invented. It is a careful image-processing
 * pass over the colleague's own photograph, and every step is written down so the
 * result can be judged:
 *
 *  1. Square, face-centred crop and resize to 1024×1024 — the same framing for
 *     every colleague (sharp's attention strategy, the same one the published set
 *     was made with).
 *  2. Exposure and levels from the luminance percentiles (0.5% and 99.5%), one
 *     curve on all three channels so the colours do not shift; 75% strength.
 *  3. A gentle gray-world white balance, gain clamped to ±6%, 60% strength — it
 *     takes out a colour cast without recolouring anyone.
 *  4. A soft S-curve contrast of +8%.
 *  5. Skin-tone evening only on pixels in the skin hue band: 4% less saturation
 *     and 2% lift. No smoothing, no reshaping, no beauty effect.
 *  6. The real background is quieted towards one studio tone: outside a soft
 *     ellipse around the head and shoulders it is desaturated by up to 22% and
 *     darkened by up to 10%, with a light vignette. The background is not
 *     replaced, segmented or drawn over.
 *  7. Sharpening: sigma 1.0 for a source at least 400 px on its short side;
 *     a small source gets sigma 0.6 with a lower threshold, so the two small
 *     originals (اسحاق رحیمیان 195×183 and الهام واعظ 190×190) are not haloed
 *     or given false detail.
 *  8. WebP, quality 80, effort 6 — written to portraits/enhanced/ and, published,
 *     to public/portraits/.
 *
 * The originals in portraits/originals/ are never touched: they are the backup
 * of what the clinic serves. The workflow commits only the enhanced files.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { FACE_PORTRAITS } from '../src/data/portraits';

const ROOT = process.cwd();
const ORIGINALS = path.join(ROOT, 'portraits', 'originals');
const ENHANCED = path.join(ROOT, 'portraits', 'enhanced');
const PUBLISHED = path.join(ROOT, 'public', 'portraits');

const SIZE = 1024;
const QUALITY = 80;
/** A source whose shorter side is under this is enlarged, so it is sharpened gently. */
const SMALL_SOURCE = 400;

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

const luminance = (r: number, g: number, b: number): number =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

function percentile(histogram: Uint32Array, total: number, fraction: number): number {
  const target = Math.floor(total * fraction);
  let sum = 0;
  for (let value = 0; value < 256; value += 1) {
    sum += histogram[value];
    if (sum >= target) return value;
  }
  return 255;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Every step of the enhancement, on a raw 3-channel square buffer. */
function enhancePixels(data: Buffer, width: number, height: number): void {
  const pixels = width * height;
  const histogram = new Uint32Array(256);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let i = 0; i < pixels; i += 1) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    histogram[Math.round(luminance(r, g, b))] += 1;
    sumR += r;
    sumG += g;
    sumB += b;
  }

  // 2. Exposure and levels: one luminance curve, so no channel loses its colour.
  const low = percentile(histogram, pixels, 0.005);
  const high = percentile(histogram, pixels, 0.995);
  const span = Math.max(high - low, 12);
  const scale = clamp(247 / span, 0.85, 1.7);

  // 3. White balance: gray-world, bounded and partial.
  const meanR = sumR / pixels;
  const meanG = sumG / pixels;
  const meanB = sumB / pixels;
  const gray = (meanR + meanG + meanB) / 3;
  const gainR = 1 + 0.6 * (clamp(gray / Math.max(meanR, 1), 0.94, 1.06) - 1);
  const gainG = 1 + 0.6 * (clamp(gray / Math.max(meanG, 1), 0.94, 1.06) - 1);
  const gainB = 1 + 0.6 * (clamp(gray / Math.max(meanB, 1), 0.94, 1.06) - 1);

  const centreX = 0.5 * width;
  const centreY = 0.44 * height;
  const radiusX = 0.4 * width;
  const radiusY = 0.48 * height;

  for (let i = 0; i < pixels; i += 1) {
    const x = i % width;
    const y = (i - x) / width;
    let r = data[i * 3];
    let g = data[i * 3 + 1];
    let b = data[i * 3 + 2];

    // 2. Levels, at 75% strength so a dark photograph is lifted, not flattened.
    r += 0.75 * (clamp((r - low) * scale + 4, 0, 255) - r);
    g += 0.75 * (clamp((g - low) * scale + 4, 0, 255) - g);
    b += 0.75 * (clamp((b - low) * scale + 4, 0, 255) - b);

    // 3. White balance.
    r *= gainR;
    g *= gainG;
    b *= gainB;

    // 4. A soft S-curve: +8% contrast around mid-grey.
    r = (r - 127.5) * 1.08 + 127.5;
    g = (g - 127.5) * 1.08 + 127.5;
    b = (b - 127.5) * 1.08 + 127.5;

    // 5. Skin-tone evening, only inside the skin hue band.
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta > 8 && max > 60) {
      let hue = 0;
      if (max === r) hue = 60 * ((((g - b) / delta) % 6) + 6) % 360;
      else if (max === g) hue = 60 * ((b - r) / delta + 2);
      else hue = 60 * ((r - g) / delta + 4);
      const saturation = delta / max;
      if (hue >= 8 && hue <= 45 && saturation >= 0.1 && saturation <= 0.7 && max <= 250) {
        const grey = luminance(r, g, b);
        r = (grey + (r - grey) * 0.96) * 1.02;
        g = (grey + (g - grey) * 0.96) * 1.02;
        b = (grey + (b - grey) * 0.96) * 1.02;
      }
    }

    // 6. The real background, quieted towards one studio tone.
    const dx = (x - centreX) / radiusX;
    const dy = (y - centreY) / radiusY;
    const weight = smoothstep(0.9, 1.4, Math.sqrt(dx * dx + dy * dy));
    if (weight > 0) {
      const grey = luminance(r, g, b);
      const keep = 1 - 0.22 * weight;
      const shade = 1 - 0.1 * weight;
      r = (grey + (r - grey) * keep) * shade;
      g = (grey + (g - grey) * keep) * shade;
      b = (grey + (b - grey) * keep) * shade;
    }

    data[i * 3] = clamp(Math.round(r), 0, 255);
    data[i * 3 + 1] = clamp(Math.round(g), 0, 255);
    data[i * 3 + 2] = clamp(Math.round(b), 0, 255);
  }
}

async function main(): Promise<void> {
  await mkdir(ENHANCED, { recursive: true });
  await mkdir(PUBLISHED, { recursive: true });

  let done = 0;
  let failed = 0;
  for (const portrait of FACE_PORTRAITS) {
    const slug = portrait.id.replace(/\s+/g, '-');
    const source = path.join(ORIGINALS, portrait.file);
    const target = path.join(ENHANCED, `${slug}.webp`);
    const published = path.join(PUBLISHED, `${slug}.webp`);
    try {
      const input = await readFile(source);
      const meta = await sharp(input).metadata();
      const shortSide = Math.min(meta.width ?? 0, meta.height ?? 0);
      const small = shortSide < SMALL_SOURCE;

      const square = await sharp(input)
        .rotate()
        .resize({ width: SIZE, height: SIZE, fit: 'cover', position: sharp.strategy.attention })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      if (square.info.channels !== 3) {
        throw new Error(`${portrait.file} did not give three channels`);
      }
      enhancePixels(square.data, square.info.width, square.info.height);

      const output = await sharp(square.data, {
        raw: { width: square.info.width, height: square.info.height, channels: 3 },
      })
        .sharpen(
          small
            ? { sigma: 0.6, m1: 0.25, m2: 0.3 }
            : { sigma: 1, m1: 0.5, m2: 0.6 },
        )
        .webp({ quality: QUALITY, effort: 6 })
        .toBuffer();

      await writeFile(target, output);
      await writeFile(published, output);
      done += 1;
      console.log(
        `${portrait.id}: ${shortSide}px source${small ? ' (gentle sharpen)' : ''}, ${(input.byteLength / 1024).toFixed(0)} KB → ${(output.byteLength / 1024).toFixed(0)} KB`,
      );
    } catch (error) {
      failed += 1;
      console.error(`${portrait.id}: ${(error as Error).message}`);
    }
  }

  console.log(`${done} portraits enhanced, ${failed} failed, of ${FACE_PORTRAITS.length}`);
  if (failed > 0) process.exitCode = 1;
}

void main();
