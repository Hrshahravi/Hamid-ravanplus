/*
 * The portrait finishing pipeline.
 *
 * Runs on GitHub Actions (see .github/workflows/enhance-portraits.yml), after
 * scripts/cutoutPortraits.py has removed each colleague's background with the
 * birefnet-portrait segmentation model. A phone has no shell.
 *
 * What this step does, for each colleague's own photograph:
 *
 *  1. The square framing is set from the FACE: the face's centre is placed on
 *     the horizontal centre of the frame at 42% from the top, and the frame is
 *     7 × the distance between the two eyes (a face is about 2.9 eye distances
 *     tall, so the frame is the 2.6 × face height it always was, without
 *     trusting a box that YuNet draws loose around a headscarf or a chin). So
 *     every portrait has the same head size and head-and-shoulders
 *     composition, whatever the camera distance was. A low-resolution original
 *     is framed no tighter than its own shorter side, so its pixels are widened
 *     rather than stretched into a face too small to enlarge; a close-up is
 *     never padded past the photograph's own longer side, which would shrink
 *     the head into a field of gray. When no face was found, the silhouette is
 *     used and the run says so.
 *  2. The cutout is composited on ONE uniform studio gray (#A6A9AD). This is a
 *     real background replacement: the old background pixels are gone, not
 *     desaturated. The edges are the segmentation model's own alpha.
 *  3. Exposure and levels are computed from the SUBJECT pixels only (the gray
 *     background never skews them): luminance percentiles 0.5% and 99.5%, one
 *     curve on all three channels, 75% strength.
 *  4. A gentle gray-world white balance on the subject: gain bounded to ±6%,
 *     60% strength.
 *  5. A soft S-curve contrast of +8%.
 *  6. Skin-tone evening only inside the skin hue band: 4% less saturation and
 *     a 2% lift. No smoothing, no reshaping, no beauty effect.
 *  7. A masked unsharp mask on the subject's interior only (the soft edge and
 *     the gray background are left alone, so no halo is drawn on the
 *     silhouette): 0.38 for a normal source, 0.2 for a source under 400 px.
 *  8. WebP at quality 80, written to portraits/enhanced/ and public/portraits/.
 *
 * The cutouts come from scripts/cutoutPortraits.py; if one is missing this
 * step stops with that name rather than publishing a photograph it did not
 * replace the background of. Nothing here generates, redraws or reshapes a
 * face. The originals in portraits/originals/ are never written to.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { FACE_PORTRAITS } from '../src/data/portraits';

const ROOT = process.cwd();
// The clinic's own files, as downloaded; read only, never written to.
const ORIGINALS = path.join(ROOT, 'portraits', 'originals');
const CUTOUTS = path.join(ROOT, 'portraits', 'cutouts');
const ENHANCED = path.join(ROOT, 'portraits', 'enhanced');
const PUBLISHED = path.join(ROOT, 'public', 'portraits');
/** The whole collection in one image, for the before-and-after check. */
const SHEET_BEFORE = path.join(ROOT, 'portraits', 'contact-sheet-originals.png');
const SHEET_AFTER = path.join(ROOT, 'portraits', 'contact-sheet.png');

const SIZE = 1024;
const QUALITY = 80;
/** A source whose shorter side is under this is enlarged, so it is sharpened lightly. */
const SMALL_SOURCE = 400;
/** The one studio gray every portrait is set on: a light-to-medium neutral gray. */
const STUDIO = { r: 166, g: 169, b: 173 };
/**
 * The frame's side as a multiple of the distance between the eyes. A face is
 * about 2.9 eye distances tall, so this is the 2.6 × the face height the
 * framing has always used, measured on the feature that does not change with a
 * scarf, a beard or a loose detection box: the head then stands at about half
 * the frame, for every colleague.
 */
const EYE_FRAME = 7;
/** The narrowest frame, unless the photograph itself is smaller. */
const MIN_SIDE = 256;

interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The distance between the two eyes, as YuNet reports it. */
  eyes?: number;
  /** YuNet's own confidence in the face. */
  score?: number;
}

interface CutoutMeta {
  id: string;
  file: string;
  width: number;
  height: number;
  face: FaceBox | null;
  model: string;
}

interface Crop {
  left: number;
  top: number;
  side: number;
  /** True when no face was found and the silhouette set the framing. */
  fallback: boolean;
}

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

/** The same head-and-shoulders framing for every colleague, set from the face. */
function cropForFace(face: FaceBox, width: number, height: number): Crop {
  const centreX = face.x + face.w / 2;
  const centreY = face.y + face.h / 2;
  // A face box is about 2.9 eye distances tall; the box is only a stand-in for
  // an older cutout that recorded no eyes.
  const eyes = face.eyes && face.eyes > 0 ? face.eyes : face.h / 2.9;
  const shorter = Math.min(width, height);
  const longer = Math.max(width, height);

  let side = EYE_FRAME * eyes;
  // A low-resolution original is framed wide rather than cropped into a face
  // too small to enlarge.
  if (shorter < SMALL_SOURCE) side = Math.max(side, shorter);
  // A close-up keeps its own frame: padding past the photograph would only add
  // gray around a head that is already larger than the frame.
  side = Math.min(Math.max(side, Math.min(MIN_SIDE, longer)), longer);

  return {
    left: Math.round(centreX - side / 2),
    top: Math.round(centreY - side * 0.42),
    side: Math.round(side),
    fallback: false,
  };
}

/** No face found: frame the silhouette, and say that the framing is a fallback. */
function cropForSilhouette(
  width: number,
  height: number,
  alpha: Uint8Array,
): Crop {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (alpha[y * width + x] > 128) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) {
    const side = Math.min(width, height);
    return { left: Math.round((width - side) / 2), top: Math.round((height - side) / 2), side, fallback: true };
  }
  const bodyWidth = right - left + 1;
  const side = Math.max(256, Math.round(Math.max(bodyWidth * 1.9, (bottom - top + 1) * 0.9)));
  return {
    left: Math.round((left + right) / 2 - side / 2),
    top: Math.round(top - side * 0.14),
    side,
    fallback: true,
  };
}

/*
 * The subject-only pixel work, on the 1024 RGB buffer with the gray background
 * and the alpha coverage beside it. Only pixels the segmentation says are the
 * person are measured and changed; the background stays exactly STUDIO.
 */
function finishSubject(
  rgb: Buffer,
  alpha: Uint8Array,
  smallSource: boolean,
): void {
  const pixels = SIZE * SIZE;
  const histogram = new Uint32Array(256);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let counted = 0;
  for (let i = 0; i < pixels; i += 1) {
    if (alpha[i] < 160) continue;
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    histogram[Math.round(luminance(r, g, b))] += 1;
    sumR += r;
    sumG += g;
    sumB += b;
    counted += 1;
  }
  if (counted < 1000) return;

  // Exposure and levels: one luminance curve, from the subject's own pixels.
  const low = percentile(histogram, counted, 0.005);
  const high = percentile(histogram, counted, 0.995);
  const scale = clamp(247 / Math.max(high - low, 12), 0.85, 1.7);

  // White balance: gray-world on the subject, bounded and partial.
  const meanR = sumR / counted;
  const meanG = sumG / counted;
  const meanB = sumB / counted;
  const gray = (meanR + meanG + meanB) / 3;
  const gainR = 1 + 0.6 * (clamp(gray / Math.max(meanR, 1), 0.94, 1.06) - 1);
  const gainG = 1 + 0.6 * (clamp(gray / Math.max(meanG, 1), 0.94, 1.06) - 1);
  const gainB = 1 + 0.6 * (clamp(gray / Math.max(meanB, 1), 0.94, 1.06) - 1);

  for (let i = 0; i < pixels; i += 1) {
    const coverage = alpha[i];
    if (coverage < 6) continue;
    // The soft edge is left out of the curve, so the gray never picks up a halo.
    const weight = smoothstep(8, 232, coverage);
    if (weight <= 0) continue;
    let r = rgb[i * 3];
    let g = rgb[i * 3 + 1];
    let b = rgb[i * 3 + 2];
    const beforeR = r;
    const beforeG = g;
    const beforeB = b;

    r += 0.75 * (clamp((r - low) * scale + 4, 0, 255) - r);
    g += 0.75 * (clamp((g - low) * scale + 4, 0, 255) - g);
    b += 0.75 * (clamp((b - low) * scale + 4, 0, 255) - b);

    r *= gainR;
    g *= gainG;
    b *= gainB;

    r = (r - 127.5) * 1.08 + 127.5;
    g = (g - 127.5) * 1.08 + 127.5;
    b = (b - 127.5) * 1.08 + 127.5;

    // Skin-tone evening, only inside the skin hue band.
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta > 8 && max > 60) {
      let hue = 0;
      if (max === r) hue = 60 * (((((g - b) / delta) % 6) + 6) % 6);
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

    rgb[i * 3] = clamp(Math.round(beforeR + weight * (r - beforeR)), 0, 255);
    rgb[i * 3 + 1] = clamp(Math.round(beforeG + weight * (g - beforeG)), 0, 255);
    rgb[i * 3 + 2] = clamp(Math.round(beforeB + weight * (b - beforeB)), 0, 255);
  }

  // A masked unsharp mask: the subject's interior only, never the edge or the
  // gray, so the silhouette keeps no halo.
  const amount = smallSource ? 0.2 : 0.38;
  const source = Buffer.from(rgb);
  for (let y = 1; y < SIZE - 1; y += 1) {
    for (let x = 1; x < SIZE - 1; x += 1) {
      const i = y * SIZE + x;
      if (alpha[i] < 248) continue;
      for (let c = 0; c < 3; c += 1) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            sum += source[((y + dy) * SIZE + (x + dx)) * 3 + c];
          }
        }
        const blur = sum / 9;
        const value = source[i * 3 + c];
        rgb[i * 3 + c] = clamp(Math.round(value + amount * (value - blur)), 0, 255);
      }
    }
  }
}

/** One tile of a contact sheet, named after the colleague's own id. */
interface Tile {
  slug: string;
  image: Buffer;
}

/** One piece of a contact sheet: an image with the corner it is set at. */
interface Layer {
  input: Buffer;
  left: number;
  top: number;
}

/**
 * Every portrait of the run in a single image, so the whole collection can be
 * looked at beside its originals before anything is published. The tiles are
 * square and cropped to the middle, as the directory shows them.
 */
async function contactSheet(tiles: Tile[], columns: number): Promise<Buffer> {
  const CELL = 160;
  const LABEL = 22;
  const GAP = 12;
  const rows = Math.ceil(tiles.length / columns);
  const width = GAP + columns * (CELL + GAP);
  const height = GAP + rows * (CELL + LABEL + GAP);
  const layers: Layer[] = [];
  tiles.forEach((tile, index) => {
    const left = GAP + (index % columns) * (CELL + GAP);
    const top = GAP + Math.floor(index / columns) * (CELL + LABEL + GAP);
    layers.push({ input: tile.image, left, top });
    layers.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${LABEL}">` +
          `<text x="2" y="16" font-family="Helvetica, Arial, sans-serif" font-size="13" ` +
          `fill="#1f2937">${tile.slug}</text></svg>`,
      ),
      left,
      top: top + CELL,
    });
  });
  return sharp({
    create: {
      width,
      height,
      channels: 3 as const,
      background: { r: 233, g: 235, b: 237 },
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

async function main(): Promise<void> {
  await mkdir(ENHANCED, { recursive: true });
  await mkdir(PUBLISHED, { recursive: true });

  let done = 0;
  let fallbacks: string[] = [];
  let failed = 0;
  const before: Tile[] = [];
  const after: Tile[] = [];
  for (const portrait of FACE_PORTRAITS) {
    const slug = portrait.id.replace(/\s+/g, '-');
    try {
      const meta: CutoutMeta = JSON.parse(
        await readFile(path.join(CUTOUTS, `${slug}.json`), 'utf8'),
      );
      const cutout = await readFile(path.join(CUTOUTS, `${slug}.png`));
      const { data: rawRgba, info } = await sharp(cutout)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      if (info.channels !== 4) throw new Error('the cutout has no alpha channel');

      const alphaOf = (channels: number): Uint8Array => {
        const out = new Uint8Array(info.width * info.height);
        for (let i = 0; i < out.length; i += 1) out[i] = rawRgba[i * channels + 3];
        return out;
      };
      const cutoutAlpha = alphaOf(4);

      const crop = meta.face
        ? cropForFace(meta.face, info.width, info.height)
        : cropForSilhouette(info.width, info.height, cutoutAlpha);
      if (crop.fallback) fallbacks.push(portrait.id);

      // Pad the cutout so the square frame can reach past the photograph's
      // edge; the padding is transparent, so it becomes studio gray. The
      // padding and the extraction are two sharp calls on purpose: sharp runs
      // the operations of one pipeline in its own fixed order, and an extract
      // listed before the extend failed with "bad extract area".
      const padTop = Math.max(0, -crop.top);
      const padLeft = Math.max(0, -crop.left);
      const padBottom = Math.max(0, crop.top + crop.side - info.height);
      const padRight = Math.max(0, crop.left + crop.side - info.width);
      let padded = await sharp(cutout).ensureAlpha();
      if (padTop || padBottom || padLeft || padRight) {
        padded = padded.extend({
          top: padTop,
          bottom: padBottom,
          left: padLeft,
          right: padRight,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        });
      }
      const paddedImage = await padded.png().toBuffer();
      const frame = await sharp(paddedImage)
        .extract({
          left: crop.left + padLeft,
          top: crop.top + padTop,
          width: crop.side,
          height: crop.side,
        })
        .png()
        .toBuffer();

      // The background is replaced here: the cutout is flattened onto the one
      // studio gray, so every old background pixel is gone.
      const rgb = await sharp(frame)
        .flatten({ background: STUDIO })
        .resize({ width: SIZE, height: SIZE, fit: 'fill' })
        .removeAlpha()
        .raw()
        .toBuffer();
      const alpha = await sharp(frame)
        .ensureAlpha()
        .extractChannel('alpha')
        .resize({ width: SIZE, height: SIZE, fit: 'fill' })
        .raw()
        .toBuffer();

      const smallSource = Math.min(meta.width, meta.height) < SMALL_SOURCE;
      finishSubject(rgb, alpha, smallSource);

      const output = await sharp(rgb, {
        raw: { width: SIZE, height: SIZE, channels: 3 },
      })
        .webp({ quality: QUALITY, effort: 6 })
        .toBuffer();

      await writeFile(path.join(ENHANCED, `${slug}.webp`), output);
      await writeFile(path.join(PUBLISHED, `${slug}.webp`), output);
      before.push({
        slug,
        image: await sharp(path.join(ORIGINALS, meta.file))
          .resize(160, 160, { fit: 'cover' })
          .png()
          .toBuffer(),
      });
      after.push({
        slug,
        image: await sharp(output).resize(160, 160, { fit: 'cover' }).png().toBuffer(),
      });
      done += 1;
      console.log(
        `${portrait.id}: ${meta.face ? 'framed on the face' : 'framed on the silhouette (fallback)'}, ` +
          `${smallSource ? 'small source, light sharpen' : 'normal sharpen'}, ` +
          `${(output.byteLength / 1024).toFixed(0)} KB`,
      );
    } catch (error) {
      failed += 1;
      console.error(`${portrait.id}: ${(error as Error).message}`);
    }
  }

  console.log(`${done} portraits set on the studio gray, ${failed} failed, of ${FACE_PORTRAITS.length}`);
  if (before.length > 0) {
    await writeFile(SHEET_BEFORE, await contactSheet(before, 9));
    await writeFile(SHEET_AFTER, await contactSheet(after, 9));
    console.log(`contact sheets: ${before.length} originals beside ${after.length} studio portraits`);
  }
  if (fallbacks.length > 0) {
    console.log(`Framed on the silhouette, not the face: ${fallbacks.join(', ')}`);
  }
  if (failed > 0) process.exitCode = 1;
}

void main();
