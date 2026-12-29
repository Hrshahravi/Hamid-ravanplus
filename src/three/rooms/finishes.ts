import * as THREE from 'three';
import { SIGN_ATLAS_ROOM_ORDER, SIGN_TITLE_LINES } from './signLines';

/*
 * The finishes of the clinic, painted once into a canvas and shared by every
 * surface: wide oak planks and parquet under foot, honed travertine, calacatta
 * marble, microcement, lime plaster, walnut veneer, acoustic felt, woven fabric,
 * leather, rugs, glazed ceramic, brushed bronze and a warm studio environment.
 *
 * Every painted map also gets a normal map derived from its own grain, so the
 * timber, the stone and the fabric catch the light with real relief instead of
 * reading as flat colour. Nothing is downloaded: there are no image requests,
 * every texture is generated on first use and kept for the life of the page.
 */

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Vazirmatn", "IRANSans", Tahoma, system-ui, sans-serif';

export interface FinishQuality {
  /** Scale of generated colour maps and text panels. */
  color: number;
  /** Scale of generated normal maps; 0 skips relief on the lowest profile. */
  normal: number;
  anisotropy: number;
}

let finishQuality: FinishQuality = { color: 1, normal: 1, anisotropy: 4 };
let finishQualityLocked = false;

/**
 * Chooses how large the procedurally painted maps are for this device. Called
 * once before the clinic builds its materials: a phone keeps the same textures
 * at a lower resolution instead of uploading eight rooms of full-size 768px
 * maps, and the weakest profile drops the normal maps it cannot afford.
 */
export function setFinishQuality(profile: 'high' | 'balanced' | 'low'): void {
  if (finishQualityLocked) return;
  finishQualityLocked = true;
  finishQuality =
    profile === 'high'
      ? { color: 1, normal: 1, anisotropy: 4 }
      : profile === 'balanced'
        ? { color: 0.72, normal: 0.5, anisotropy: 2 }
        : { color: 0.52, normal: 0, anisotropy: 1 };
}

function context2d(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function scaledCanvas(source: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  if (scale >= 0.999) return source;
  const width = Math.max(2, Math.round(source.width * scale));
  const height = Math.max(2, Math.round(source.height * scale));
  const context = context2d(width, height);
  if (!context) return source;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  return context.canvas;
}

/** Deterministic noise, so the grain is identical on every visit. */
function ledger(seed: number): () => number {
  let value = seed % 4294967296;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function finish(canvas: HTMLCanvasElement, tile: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(scaledCanvas(canvas, finishQuality.color));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = finishQuality.anisotropy;
  if (tile) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * A normal map read back from the painted grain. The canvas is our own, so its
 * pixels are reachable; if a browser refuses the read, the surface simply keeps
 * its colour map and no relief, and nothing breaks.
 */
function relief(canvas: HTMLCanvasElement, strength: number): THREE.DataTexture | null {
  if (finishQuality.normal <= 0) return null;
  const source = scaledCanvas(canvas, finishQuality.normal);
  const context = source.getContext('2d');
  if (!context) return null;
  let pixels: Uint8ClampedArray;
  try {
    pixels = context.getImageData(0, 0, source.width, source.height).data;
  } catch {
    return null;
  }
  const width = source.width;
  const height = source.height;
  const out = new Uint8Array(width * height * 4);
  const heightAt = (x: number, y: number): number => {
    const cx = (x + width) % width;
    const cy = (y + height) % height;
    const index = (cy * width + cx) * 4;
    return (pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114) / 255;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * strength;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const index = (y * width + x) * 4;
      out[index] = ((-dx / length) * 0.5 + 0.5) * 255;
      out[index + 1] = ((-dy / length) * 0.5 + 0.5) * 255;
      out[index + 2] = (1 / length) * 127.5 + 127;
      out[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(out, width, height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/* -------------------------------------------------------------------- nature */

let oakMap: THREE.CanvasTexture | null = null;
let oakNormal: THREE.DataTexture | null = null;

/**
 * Eight oak planks in one 2.4 m tile, so a plank is a real 300 mm wide board: grain,
 * a few knots, a thin joint and only a scattering of butt joints, staggered, so
 * the floor reads as long boards instead of a grid of tiles.
 */
export function oakPlanks(): THREE.CanvasTexture | null {
  if (oakMap) return oakMap;
  const context = context2d(768, 768);
  if (!context) return null;
  const random = ledger(19);
  const planks = 8;
  const height = 768 / planks;

  for (let plank = 0; plank < planks; plank += 1) {
    context.fillStyle = `hsl(${28 + random() * 8}, ${32 + random() * 9}%, ${39 + random() * 9}%)`;
    context.fillRect(0, plank * height, 768, height);

    for (let grain = 0; grain < 22; grain += 1) {
      const start = plank * height + 2 + random() * (height - 4);
      context.beginPath();
      context.moveTo(0, start);
      let x = 0;
      let y = start;
      while (x < 768) {
        const step = 22 + random() * 52;
        context.quadraticCurveTo(
          x + step / 2,
          y + (random() - 0.5) * 5,
          Math.min(768, x + step),
          y + (random() - 0.5) * 3,
        );
        x += step;
      }
      context.strokeStyle =
        random() > 0.42 ? 'rgba(58, 35, 18, 0.14)' : 'rgba(250, 232, 204, 0.12)';
      context.lineWidth = 0.4 + random() * 1.2;
      context.stroke();
    }

    if (random() > 0.62) {
      const knotX = 40 + random() * 680;
      const knotY = plank * height + height * (0.28 + random() * 0.44);
      for (let ring = 5; ring > 0; ring -= 1) {
        context.beginPath();
        context.ellipse(knotX, knotY, ring * 2.2, ring * 1.1, 0, 0, Math.PI * 2);
        context.strokeStyle = 'rgba(52, 32, 16, 0.13)';
        context.lineWidth = 0.9;
        context.stroke();
      }
    }

    // A thin joint along the board, and a butt joint on fewer than half of them:
    // an aligned joint across every board is what made the floor read as tiles.
    context.fillStyle = 'rgba(34, 21, 12, 0.4)';
    context.fillRect(0, plank * height, 768, 1.2);
    if (random() > 0.52) {
      const butt = 40 + random() * 688;
      context.fillStyle = 'rgba(34, 21, 12, 0.32)';
      context.fillRect(butt, plank * height, 1.2, height);
    }
  }

  const speckle = ledger(23);
  for (let dot = 0; dot < 1500; dot += 1) {
    context.fillStyle = speckle() > 0.5 ? 'rgba(255, 242, 218, 0.05)' : 'rgba(38, 24, 12, 0.05)';
    context.fillRect(speckle() * 768, speckle() * 768, 1.5, 1.5);
  }

  oakMap = finish(context.canvas, true);
  oakNormal = relief(context.canvas, 1.7);
  return oakMap;
}

let parquetMap: THREE.CanvasTexture | null = null;
let parquetNormal: THREE.DataTexture | null = null;

/** Engineered oak in a herringbone: the warmer floor of the family rooms. */
export function parquet(): THREE.CanvasTexture | null {
  if (parquetMap) return parquetMap;
  const context = context2d(512, 512);
  if (!context) return null;
  const random = ledger(37);
  context.fillStyle = '#7d6244';
  context.fillRect(0, 0, 512, 512);

  const length = 128;
  const width = 34;
  for (let row = -4; row < 12; row += 1) {
    for (let column = -4; column < 12; column += 1) {
      context.save();
      context.translate(column * width, row * width);
      context.rotate((row + column) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      context.fillStyle = `hsl(${27 + random() * 7}, ${30 + random() * 8}%, ${38 + random() * 10}%)`;
      context.fillRect(0, 0, length, width);
      context.strokeStyle = 'rgba(30, 19, 10, 0.5)';
      context.lineWidth = 1.4;
      context.strokeRect(0, 0, length, width);
      for (let grain = 0; grain < 6; grain += 1) {
        context.beginPath();
        context.moveTo(0, 3 + random() * (width - 6));
        context.lineTo(length, 3 + random() * (width - 6));
        context.strokeStyle = random() > 0.5 ? 'rgba(56, 34, 17, 0.14)' : 'rgba(250, 232, 202, 0.1)';
        context.lineWidth = 0.8;
        context.stroke();
      }
      context.restore();
    }
  }

  parquetMap = finish(context.canvas, true);
  parquetNormal = relief(context.canvas, 2.2);
  return parquetMap;
}

let stoneMap: THREE.CanvasTexture | null = null;
let stoneNormal: THREE.DataTexture | null = null;

/** Banded travertine: soft strata, open pores and a little veining. */
export function travertine(): THREE.CanvasTexture | null {
  if (stoneMap) return stoneMap;
  const context = context2d(512, 512);
  if (!context) return null;
  const random = ledger(31);
  context.fillStyle = '#d3c7b2';
  context.fillRect(0, 0, 512, 512);

  for (let band = 0; band < 40; band += 1) {
    context.fillStyle = `hsla(38, ${9 + random() * 9}%, ${72 + random() * 10}%, ${0.22 + random() * 0.4})`;
    context.fillRect(0, random() * 512, 512, 3 + random() * 16);
  }

  for (let pore = 0; pore < 620; pore += 1) {
    context.beginPath();
    context.ellipse(
      random() * 512,
      random() * 512,
      0.9 + random() * 4.4,
      0.6 + random() * 2.2,
      0,
      0,
      Math.PI * 2,
    );
    context.fillStyle = `rgba(124, 105, 80, ${0.07 + random() * 0.15})`;
    context.fill();
  }

  for (let vein = 0; vein < 9; vein += 1) {
    context.beginPath();
    context.moveTo(0, random() * 512);
    context.bezierCurveTo(150, random() * 512, 330, random() * 512, 512, random() * 512);
    context.strokeStyle = 'rgba(148, 128, 100, 0.2)';
    context.lineWidth = 0.8;
    context.stroke();
  }

  stoneMap = finish(context.canvas, true);
  stoneNormal = relief(context.canvas, 1.1);
  return stoneMap;
}

let marbleMap: THREE.CanvasTexture | null = null;
let marbleNormal: THREE.DataTexture | null = null;

/** Calacatta marble: a pale field crossed by a few confident grey veins. */
export function marble(): THREE.CanvasTexture | null {
  if (marbleMap) return marbleMap;
  const context = context2d(512, 512);
  if (!context) return null;
  const random = ledger(53);
  const field = context.createLinearGradient(0, 0, 512, 512);
  field.addColorStop(0, '#f5f2eb');
  field.addColorStop(0.55, '#ece7dc');
  field.addColorStop(1, '#ded7c8');
  context.fillStyle = field;
  context.fillRect(0, 0, 512, 512);

  for (let cloud = 0; cloud < 22; cloud += 1) {
    const x = random() * 512;
    const y = random() * 512;
    const gradient = context.createRadialGradient(x, y, 4, x, y, 60 + random() * 150);
    gradient.addColorStop(0, 'rgba(198, 194, 184, 0.16)');
    gradient.addColorStop(1, 'rgba(198, 194, 184, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 512);
  }

  for (let vein = 0; vein < 7; vein += 1) {
    const y = random() * 512;
    context.beginPath();
    context.moveTo(-20, y);
    context.bezierCurveTo(
      120,
      y + (random() - 0.5) * 150,
      300,
      y + (random() - 0.5) * 190,
      532,
      y + (random() - 0.5) * 90,
    );
    context.strokeStyle = `rgba(${104 + random() * 40}, ${108 + random() * 40}, ${110 + random() * 40}, ${0.2 + random() * 0.22})`;
    context.lineWidth = 1 + random() * 3.4;
    context.stroke();
  }

  marbleMap = finish(context.canvas, true);
  marbleNormal = relief(context.canvas, 0.7);
  return marbleMap;
}

let cementMap: THREE.CanvasTexture | null = null;
let cementNormal: THREE.DataTexture | null = null;

/** Microcement: a hand-trowelled field, matte, cloudy and never flat. */
export function microcement(): THREE.CanvasTexture | null {
  if (cementMap) return cementMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(71);
  context.fillStyle = '#c9c1b4';
  context.fillRect(0, 0, 256, 256);

  for (let cloud = 0; cloud < 60; cloud += 1) {
    const x = random() * 256;
    const y = random() * 256;
    const radius = 12 + random() * 62;
    const gradient = context.createRadialGradient(x, y, 2, x, y, radius);
    const tone = random() > 0.5 ? 255 : 120;
    gradient.addColorStop(0, `rgba(${tone}, ${tone}, ${tone}, ${0.02 + random() * 0.05})`);
    gradient.addColorStop(1, `rgba(${tone}, ${tone}, ${tone}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  }

  for (let speck = 0; speck < 1200; speck += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 253, 247, 0.07)' : 'rgba(96, 90, 82, 0.07)';
    context.fillRect(random() * 256, random() * 256, 1, 1);
  }

  cementMap = finish(context.canvas, true);
  cementNormal = relief(context.canvas, 1.4);
  return cementMap;
}

let plasterMap: THREE.CanvasTexture | null = null;
let plasterNormal: THREE.DataTexture | null = null;

/** Hand-applied lime plaster, with the trowel's own soft cloud in it. */
export function plaster(): THREE.CanvasTexture | null {
  if (plasterMap) return plasterMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(83);
  context.fillStyle = '#e7e0d2';
  context.fillRect(0, 0, 256, 256);
  for (let sweep = 0; sweep < 90; sweep += 1) {
    context.beginPath();
    context.ellipse(
      random() * 256,
      random() * 256,
      18 + random() * 70,
      8 + random() * 26,
      random() * Math.PI,
      0,
      Math.PI * 2,
    );
    context.fillStyle = random() > 0.5 ? 'rgba(255, 253, 245, 0.05)' : 'rgba(139, 130, 116, 0.05)';
    context.fill();
  }
  plasterMap = finish(context.canvas, true);
  plasterNormal = relief(context.canvas, 0.8);
  return plasterMap;
}

let veneerMap: THREE.CanvasTexture | null = null;
let veneerNormal: THREE.DataTexture | null = null;

/** Book-matched walnut veneer: two mirrored panels of vertical grain. */
export function walnutVeneer(): THREE.CanvasTexture | null {
  if (veneerMap) return veneerMap;
  const context = context2d(512, 512);
  if (!context) return null;
  const random = ledger(97);
  context.fillStyle = '#4a3626';
  context.fillRect(0, 0, 512, 512);

  for (let half = 0; half < 2; half += 1) {
    for (let board = 0; board < 7; board += 1) {
      const x = half * 256 + board * 36.6;
      context.fillStyle = `hsl(${24 + random() * 7}, ${28 + random() * 10}%, ${24 + random() * 10}%)`;
      context.fillRect(x, 0, 36, 512);
      for (let line = 0; line < 24; line += 1) {
        context.beginPath();
        let y = 0;
        const startX = x + 4 + random() * 28;
        context.moveTo(startX, 0);
        while (y < 512) {
          const step = 34 + random() * 60;
          context.quadraticCurveTo(
            startX + (random() - 0.5) * 7,
            y + step / 2,
            startX + (random() - 0.5) * 3,
            Math.min(512, y + step),
          );
          y += step;
        }
        context.strokeStyle = random() > 0.5 ? 'rgba(18, 12, 7, 0.24)' : 'rgba(214, 178, 134, 0.09)';
        context.lineWidth = 0.6 + random() * 1.6;
        context.stroke();
      }
    }
  }
  context.fillStyle = 'rgba(14, 10, 6, 0.5)';
  context.fillRect(255, 0, 2, 512);

  veneerMap = finish(context.canvas, true);
  veneerNormal = relief(context.canvas, 1.9);
  return veneerMap;
}

let feltMap: THREE.CanvasTexture | null = null;
let feltNormal: THREE.DataTexture | null = null;

/** Acoustic felt: dense wool fibre, soft to look at and matte to the light. */
export function felt(): THREE.CanvasTexture | null {
  if (feltMap) return feltMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(113);
  context.fillStyle = '#8d8b83';
  context.fillRect(0, 0, 256, 256);
  for (let fibre = 0; fibre < 5200; fibre += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 255, 248, 0.1)' : 'rgba(52, 52, 46, 0.1)';
    context.fillRect(random() * 256, random() * 256, 1.4 + random() * 2, 1 + random() * 1.4);
  }
  feltMap = finish(context.canvas, true);
  feltNormal = relief(context.canvas, 2.6);
  return feltMap;
}

let fabricMap: THREE.CanvasTexture | null = null;
let fabricNormal: THREE.DataTexture | null = null;

/** A tight upholstery weave: warp, weft and the slub of a natural yarn. */
export function upholsteryWeave(): THREE.CanvasTexture | null {
  if (fabricMap) return fabricMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(127);
  context.fillStyle = '#dedbd2';
  context.fillRect(0, 0, 256, 256);

  for (let warp = 0; warp < 128; warp += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 255, 250, 0.2)' : 'rgba(112, 108, 99, 0.16)';
    context.fillRect(warp * 2, 0, 1, 256);
  }
  for (let weft = 0; weft < 128; weft += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 255, 250, 0.14)' : 'rgba(105, 101, 92, 0.12)';
    context.fillRect(0, weft * 2, 256, 1);
  }
  for (let slub = 0; slub < 420; slub += 1) {
    context.fillStyle = 'rgba(255, 253, 246, 0.1)';
    context.fillRect(random() * 256, random() * 256, 2 + random() * 7, 1);
  }

  fabricMap = finish(context.canvas, true);
  fabricNormal = relief(context.canvas, 2.2);
  return fabricMap;
}

let leatherMap: THREE.CanvasTexture | null = null;
let leatherNormal: THREE.DataTexture | null = null;

/** Aniline leather: pebbled grain, a warm patina and a soft satin sheen. */
export function leather(): THREE.CanvasTexture | null {
  if (leatherMap) return leatherMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(139);
  context.fillStyle = '#cbbca8';
  context.fillRect(0, 0, 256, 256);
  for (let pebble = 0; pebble < 2600; pebble += 1) {
    const x = random() * 256;
    const y = random() * 256;
    const radius = 1.4 + random() * 3.4;
    context.beginPath();
    context.ellipse(x, y, radius, radius * (0.6 + random() * 0.6), random() * Math.PI, 0, Math.PI * 2);
    context.fillStyle = random() > 0.5 ? 'rgba(255, 250, 240, 0.1)' : 'rgba(88, 76, 62, 0.1)';
    context.fill();
    context.strokeStyle = 'rgba(72, 60, 48, 0.06)';
    context.lineWidth = 0.5;
    context.stroke();
  }
  leatherMap = finish(context.canvas, true);
  leatherNormal = relief(context.canvas, 2.8);
  return leatherMap;
}

let rugMap: THREE.CanvasTexture | null = null;
let rugNormal: THREE.DataTexture | null = null;

/** A hand-knotted rug: a field of pile with a restrained geometric motif. */
export function rugWeave(): THREE.CanvasTexture | null {
  if (rugMap) return rugMap;
  const context = context2d(512, 512);
  if (!context) return null;
  const random = ledger(151);
  context.fillStyle = '#b6ada0';
  context.fillRect(0, 0, 512, 512);

  for (let knot = 0; knot < 12000; knot += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 252, 246, 0.09)' : 'rgba(84, 78, 70, 0.09)';
    context.fillRect(random() * 512, random() * 512, 2.2, 2.2);
  }

  // A layered hand-knotted border, a quiet lattice across the field and a
  // central medallion: the depth a real rug adds to a room, without a download.
  context.strokeStyle = 'rgba(240, 234, 222, 0.26)';
  context.lineWidth = 2;
  for (let band = 1; band < 6; band += 1) {
    context.strokeRect(band * 22, band * 22, 512 - band * 44, 512 - band * 44);
  }
  context.strokeStyle = 'rgba(52, 46, 40, 0.2)';
  context.lineWidth = 1;
  for (let band = 1; band < 5; band += 1) {
    context.strokeRect(band * 28, band * 28, 512 - band * 56, 512 - band * 56);
  }
  for (let row = 0; row < 9; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      const x = 82 + col * 43.5;
      const y = 82 + row * 43.5;
      context.beginPath();
      context.moveTo(x, y - 10);
      context.lineTo(x + 10, y);
      context.lineTo(x, y + 10);
      context.lineTo(x - 10, y);
      context.closePath();
      context.strokeStyle = 'rgba(238, 230, 216, 0.12)';
      context.lineWidth = 1;
      context.stroke();
    }
  }
  context.save();
  context.translate(256, 256);
  context.rotate(Math.PI / 4);
  for (const radius of [126, 96, 62]) {
    context.strokeStyle = radius === 62 ? 'rgba(244, 237, 223, 0.22)' : 'rgba(236, 228, 212, 0.15)';
    context.lineWidth = radius === 96 ? 4 : 2;
    context.strokeRect(-radius, -radius, radius * 2, radius * 2);
  }
  context.restore();
  context.beginPath();
  context.arc(256, 256, 30, 0, Math.PI * 2);
  context.strokeStyle = 'rgba(242, 235, 221, 0.22)';
  context.lineWidth = 3;
  context.stroke();

  rugMap = finish(context.canvas, true);
  rugNormal = relief(context.canvas, 3);
  return rugMap;
}

let ceramicMap: THREE.CanvasTexture | null = null;

/** A glazed ceramic: mottled, with the light breaking on its glaze. */
export function ceramic(): THREE.CanvasTexture | null {
  if (ceramicMap) return ceramicMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(163);
  context.fillStyle = '#efeae0';
  context.fillRect(0, 0, 256, 256);
  for (let mottle = 0; mottle < 120; mottle += 1) {
    const x = random() * 256;
    const y = random() * 256;
    const gradient = context.createRadialGradient(x, y, 1, x, y, 6 + random() * 42);
    gradient.addColorStop(0, `rgba(190, 196, 188, ${0.05 + random() * 0.1})`);
    gradient.addColorStop(1, 'rgba(190, 196, 188, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  }
  ceramicMap = finish(context.canvas, true);
  return ceramicMap;
}

let metalMap: THREE.CanvasTexture | null = null;
let metalNormal: THREE.DataTexture | null = null;

/** Brushed bronze: fine parallel lines, so the metal catches a highlight. */
export function brushedMetal(): THREE.CanvasTexture | null {
  if (metalMap) return metalMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(173);
  context.fillStyle = '#c9ae80';
  context.fillRect(0, 0, 256, 256);
  for (let line = 0; line < 900; line += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 246, 226, 0.12)' : 'rgba(96, 78, 52, 0.1)';
    context.fillRect(0, random() * 256, 256, 0.7);
  }
  metalMap = finish(context.canvas, true);
  metalNormal = relief(context.canvas, 1.2);
  return metalMap;
}

let artMap: THREE.CanvasTexture | null = null;

/** A calm abstract wash; each room's accent tints it in its own material. */
export function abstractArt(): THREE.CanvasTexture | null {
  if (artMap) return artMap;
  const context = context2d(384, 512);
  if (!context) return null;
  const random = ledger(47);
  const wash = context.createLinearGradient(0, 0, 0, 512);
  wash.addColorStop(0, '#efeae0');
  wash.addColorStop(0.55, '#e4dfd3');
  wash.addColorStop(1, '#b3aca0');
  context.fillStyle = wash;
  context.fillRect(0, 0, 384, 512);

  for (let stroke = 0; stroke < 16; stroke += 1) {
    const x = random() * 384;
    const y = 60 + random() * 420;
    context.beginPath();
    context.moveTo(x - 120 - random() * 90, y + 40);
    context.bezierCurveTo(x - 60, y - 90 - random() * 40, x + 70, y + 80 + random() * 40, x + 150, y + 20);
    context.strokeStyle = `rgba(${random() > 0.5 ? '78, 82, 76' : '252, 248, 240'}, ${0.06 + random() * 0.12})`;
    context.lineWidth = 10 + random() * 34;
    context.lineCap = 'round';
    context.stroke();
  }

  context.beginPath();
  context.arc(192, 236, 92, 0.4, Math.PI * 1.5);
  context.strokeStyle = 'rgba(60, 62, 58, 0.26)';
  context.lineWidth = 2;
  context.stroke();

  context.fillStyle = 'rgba(40, 42, 38, 0.16)';
  context.fillRect(0, 384, 384, 2);

  artMap = finish(context.canvas, false);
  return artMap;
}

/* ----------------------------------------------------------------- materials */

const shared = new Map<string, THREE.Material>();

/**
 * A PBR roughness map derived from a finish's own painted colour map: darker
 * pores and weave valleys become a little more matte, raised grain and stone
 * flecks catch a sharper reflection. It is cached per source texture and kept
 * small (128 px), so every material shares one subtle variation map instead of
 * each owning another full-size image.
 */
const roughnessMaps = new WeakMap<THREE.Texture, THREE.DataTexture>();

function roughnessFor(map: THREE.Texture | null, base = 0.88, contrast = 0.12): THREE.DataTexture | null {
  if (!map) return null;
  const cached = roughnessMaps.get(map);
  if (cached) return cached;
  const image = map.image as HTMLCanvasElement | undefined;
  if (!image || typeof image.getContext !== 'function') return null;
  const size = 128;
  const context = context2d(size, size);
  if (!context) return null;
  let pixels: Uint8ClampedArray;
  try {
    context.drawImage(image, 0, 0, size, size);
    pixels = context.getImageData(0, 0, size, size).data;
  } catch {
    return null;
  }
  const out = new Uint8Array(size * size * 4);
  for (let source = 0, target = 0; source < pixels.length; source += 4, target += 4) {
    const luminance = (pixels[source] * 0.299 + pixels[source + 1] * 0.587 + pixels[source + 2] * 0.114) / 255;
    const value = Math.max(0.45, Math.min(1, base + (luminance - 0.5) * contrast * 2));
    const byte = Math.round(value * 255);
    out[target] = byte;
    out[target + 1] = byte;
    out[target + 2] = byte;
    out[target + 3] = 255;
  }
  const texture = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  roughnessMaps.set(map, texture);
  return texture;
}

function sharedMaterial(key: string, create: () => THREE.Material): THREE.Material {
  const cached = shared.get(key);
  if (cached) return cached;
  const made = create();
  shared.set(key, made);
  return made;
}

/** Wide oak planks with a whisper of sheen, under foot along the corridor. */
export function oakFloor(): THREE.Material {
  const map = oakPlanks();
  return sharedMaterial(
    'oak-floor',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#e2d2b8',
        map,
        normalMap: oakNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.52,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.02,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.85,
      }),
  );
}

/** The softer, warmer oak of the walk: a darker plank, not a rug. */
export function runnerFloor(): THREE.Material {
  const map = oakPlanks();
  return sharedMaterial(
    'runner-floor',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#b59974',
        map,
        normalMap: oakNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.46,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.02,
        clearcoat: 0.28,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.9,
      }),
  );
}

/** Engineered herringbone oak: the warmer floor of the family rooms. */
export function parquetFloor(): THREE.Material {
  const map = parquet();
  return sharedMaterial(
    'parquet-floor',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#d8c4a6',
        map,
        normalMap: parquetNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.4,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.02,
        clearcoat: 0.36,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.95,
      }),
  );
}

/** Large-format honed travertine: the floor of the calm and recovery rooms. */
export function stoneFloor(): THREE.Material {
  const map = travertine();
  return sharedMaterial(
    'stone-floor',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#f1e8d8',
        map,
        normalMap: stoneNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.5,
        roughnessMap: roughnessFor(map, 0.9, 0.1),
        metalness: 0.01,
        clearcoat: 0.24,
        clearcoatRoughness: 0.45,
        envMapIntensity: 0.78,
      }),
  );
}

/** Honed travertine: the lower walls, the thresholds and the reception. */
export function travertineSurface(): THREE.Material {
  const map = travertine();
  return sharedMaterial(
    'travertine',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f2e9d9',
        map,
        normalMap: stoneNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.62,
        roughnessMap: roughnessFor(map, 0.92, 0.1),
        metalness: 0.02,
        envMapIntensity: 0.55,
      }),
  );
}

/** Calacatta marble: the assessment desk, the sills and the wet-room details. */
export function marbleSurface(): THREE.Material {
  const map = marble();
  return sharedMaterial(
    'marble',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#fbf9f3',
        map,
        normalMap: marbleNormal,
        normalScale: new THREE.Vector2(0.25, 0.25),
        roughness: 0.18,
        roughnessMap: roughnessFor(map, 0.86, 0.12),
        metalness: 0.02,
        clearcoat: 0.62,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.18,
      }),
  );
}

/** Oiled walnut: the ceiling slats, the wall panels and the joinery. */
export function walnutSurface(): THREE.Material {
  const map = walnutVeneer();
  return sharedMaterial(
    'walnut',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#6a5038',
        map,
        normalMap: veneerNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.46,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.04,
        envMapIntensity: 0.62,
      }),
  );
}

/** Walnut veneer wall panelling: the same timber with a finer finish. */
export function veneerWall(): THREE.Material {
  const map = walnutVeneer();
  return sharedMaterial(
    'veneer-wall',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#7b5c3f',
        map,
        normalMap: veneerNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.38,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.04,
        clearcoat: 0.3,
        clearcoatRoughness: 0.34,
        envMapIntensity: 0.8,
      }),
  );
}

/** Oak joinery, light and warm: frames, shelves, tops and rails. */
export function oakWood(): THREE.Material {
  const map = oakPlanks();
  return sharedMaterial(
    'oak-wood',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a5825a',
        map,
        normalMap: oakNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.46,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.03,
        envMapIntensity: 0.68,
      }),
  );
}

/** Dark walnut joinery: desk legs, chair frames and shadow reveals. */
export function darkWood(): THREE.Material {
  const map = walnutVeneer();
  return sharedMaterial(
    'dark-wood',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#54402c',
        map,
        normalMap: veneerNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.42,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.04,
        envMapIntensity: 0.65,
      }),
  );
}

/** Brushed champagne bronze for every trim, every frame and every pull. */
export function bronzeSurface(): THREE.Material {
  const map = brushedMetal();
  return sharedMaterial(
    'bronze',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c9ae80',
        map,
        normalMap: metalNormal,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughness: 0.22,
        roughnessMap: roughnessFor(map, 0.9, 0.12),
        metalness: 0.82,
        envMapIntensity: 1.55,
      }),
  );
}

/** Dark bronze: the lamp stems, the furniture feet and the door hardware. */
export function darkBronze(): THREE.Material {
  return sharedMaterial(
    'dark-bronze',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#5c4a34',
        metalness: 0.78,
        roughness: 0.28,
        envMapIntensity: 1.3,
      }),
  );
}

/** A microcement wall, tinted per room but one shared tooth of the trowel. */
export function microcementSurface(hex: string): THREE.Material {
  const map = microcement();
  return sharedMaterial(
    `microcement-${hex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map,
        normalMap: cementNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.82,
        roughnessMap: roughnessFor(map, 0.92, 0.1),
        metalness: 0.01,
        envMapIntensity: 0.36,
      }),
  );
}

/** Lime plaster: the calm field of most walls, warm and never pure white. */
export function plasterSurface(hex: string): THREE.Material {
  const map = plaster();
  return sharedMaterial(
    `plaster-${hex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map,
        normalMap: plasterNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.88,
        roughnessMap: roughnessFor(map, 0.94, 0.08),
        metalness: 0,
        envMapIntensity: 0.32,
      }),
  );
}

/** Acoustic felt: the wall panels that keep a conversation in the room. */
export function feltPanel(hex: string): THREE.Material {
  const map = felt();
  return sharedMaterial(
    `felt-${hex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map,
        normalMap: feltNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.96,
        roughnessMap: roughnessFor(map, 0.96, 0.06),
        metalness: 0,
        envMapIntensity: 0.22,
      }),
  );
}

/** Upholstery in the room's own colour: a wool weave with a soft sheen. */
export function fabricFor(hex: string): THREE.Material {
  const map = upholsteryWeave();
  return sharedMaterial(
    `fabric-${hex}`,
    () =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        map,
        normalMap: fabricNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.9,
        roughnessMap: roughnessFor(map, 0.94, 0.08),
        metalness: 0,
        sheen: 0.75,
        sheenRoughness: 0.6,
        envMapIntensity: 0.42,
      }),
  );
}

/** Aniline leather, for the desk chairs and the deep armchairs. */
export function leatherFor(hex: string): THREE.Material {
  const map = leather();
  return sharedMaterial(
    `leather-${hex}`,
    () =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        map,
        normalMap: leatherNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.48,
        roughnessMap: roughnessFor(map, 0.88, 0.12),
        metalness: 0.02,
        clearcoat: 0.36,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.68,
      }),
  );
}

/** A hand-knotted rug, tinted to the room: real pile and a woven motif. */
export function rugFor(hex: string): THREE.Material {
  const map = rugWeave();
  return sharedMaterial(
    `rug-${hex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map,
        normalMap: rugNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.98,
        roughnessMap: roughnessFor(map, 0.96, 0.06),
        metalness: 0,
        envMapIntensity: 0.18,
      }),
  );
}

/** Glazed ceramic for the bowls, the vases and the niche objects. */
export function ceramicFor(hex: string): THREE.Material {
  return sharedMaterial(
    `ceramic-${hex}`,
    () =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        map: ceramic(),
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 0.72,
        clearcoatRoughness: 0.2,
        envMapIntensity: 1,
      }),
  );
}

/** Quiet glass: thick, reflective and only readable when close to it. */
export function glassSurface(): THREE.Material {
  return sharedMaterial(
    'glass',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#e8f0ee',
        roughness: 0.12,
        metalness: 0,
        transparent: true,
        opacity: 0.22,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
  );
}

/** A clear window pane: reflective but nearly invisible against the daylight. */
export function windowGlass(): THREE.Material {
  return sharedMaterial(
    'window-glass',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#dce9ea',
        roughness: 0.06,
        metalness: 0,
        transparent: true,
        opacity: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
  );
}

let curtainMap: THREE.CanvasTexture | null = null;
let curtainMaterial: THREE.MeshStandardMaterial | null = null;

/**
 * Sheer linen for the pleated curtains beside the daylight windows. The map is
 * woven on a canvas: soft vertical fold shading over a warm yarn, so the drape
 * catches light instead of reading as a flat khaki panel.
 */
export function sheerCurtain(): THREE.MeshStandardMaterial {
  if (curtainMaterial) return curtainMaterial;
  if (!curtainMap) {
    const context = context2d(256, 64);
    if (context) {
      context.fillStyle = '#e7ddcb';
      context.fillRect(0, 0, 256, 64);
      for (let x = 0; x < 256; x += 1) {
        const wave = (Math.sin((x / 256) * Math.PI * 16) + 1) / 2;
        context.fillStyle =
          wave > 0.55
            ? `rgba(255, 250, 238, ${0.12 + wave * 0.16})`
            : `rgba(106, 94, 78, ${0.05 + (1 - wave) * 0.12})`;
        context.fillRect(x, 0, 1, 64);
      }
      const random = ledger(211);
      for (let slub = 0; slub < 240; slub += 1) {
        context.fillStyle = 'rgba(255, 252, 244, 0.12)';
        context.fillRect(random() * 256, random() * 64, 2 + random() * 8, 1);
      }
      curtainMap = finish(context.canvas, true);
    }
  }
  curtainMaterial = new THREE.MeshStandardMaterial({
    color: '#efe5d4',
    map: curtainMap,
    roughness: 0.96,
    metalness: 0,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 0.22,
  });
  return curtainMaterial;
}

const shadedMaterials = new Map<string, THREE.MeshBasicMaterial>();

function verticalShade(key: string, top: string, bottom: string): THREE.MeshBasicMaterial {
  const cached = shadedMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const context = context2d(16, 128);
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 16, 128);
    material.map = finish(context.canvas, false);
  }
  shadedMaterials.set(key, material);
  return material;
}

/**
 * A soft ambient-occlusion band where a wall meets the floor. It is painted,
 * not a post-processing pass, so every room gains grounded walls on a phone
 * without another shader or render target.
 */
export function wallBaseShade(): THREE.MeshBasicMaterial {
  return verticalShade('wall-base', 'rgba(10, 9, 7, 0)', 'rgba(10, 9, 7, 0.42)');
}

/** The matching ceiling-edge shade, lower and cooler than the floor contact. */
export function ceilingEdgeShade(): THREE.MeshBasicMaterial {
  return verticalShade('ceiling-edge', 'rgba(9, 10, 9, 0.24)', 'rgba(9, 10, 9, 0)');
}

/** A horizontal corner shade for wall junctions and tall niche reveals. */
export function cornerShade(): THREE.MeshBasicMaterial {
  const cached = shadedMaterials.get('corner');
  if (cached) return cached;
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const context = context2d(64, 16);
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 64, 0);
    gradient.addColorStop(0, 'rgba(9, 10, 9, 0.32)');
    gradient.addColorStop(0.55, 'rgba(9, 10, 9, 0.1)');
    gradient.addColorStop(1, 'rgba(9, 10, 9, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 16);
    material.map = finish(context.canvas, false);
  }
  shadedMaterials.set('corner', material);
  return material;
}

/** A warm ivory soffit: the calm ceiling behind the slats and the coves. */
export function ceilingPlaster(hex = '#efe7d8'): THREE.Material {
  return sharedMaterial(
    `ceiling-${hex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map: plaster(),
        roughness: 0.96,
        metalness: 0,
        envMapIntensity: 0.22,
      }),
  );
}

let timberMap: THREE.CanvasTexture | null = null;
let timberNormal: THREE.DataTexture | null = null;

/** Oiled timber battens, seen from below: the ceiling of every room. */
export function timberSlats(): THREE.CanvasTexture | null {
  if (timberMap) return timberMap;
  const context = context2d(256, 256);
  if (!context) return null;
  const random = ledger(59);
  const battens = 8;
  const width = 256 / battens;
  for (let batten = 0; batten < battens; batten += 1) {
    context.fillStyle = `hsl(${28 + random() * 6}, ${26 + random() * 8}%, ${30 + random() * 7}%)`;
    context.fillRect(batten * width, 0, width, 256);
    for (let line = 0; line < 9; line += 1) {
      context.beginPath();
      context.moveTo(batten * width + 3 + random() * (width - 6), 0);
      let y = 0;
      const x = batten * width + width / 2;
      while (y < 256) {
        const step = 26 + random() * 40;
        context.quadraticCurveTo(
          x + (random() - 0.5) * 5,
          y + step / 2,
          x + (random() - 0.5) * 2,
          Math.min(256, y + step),
        );
        y += step;
      }
      context.strokeStyle = random() > 0.5 ? 'rgba(16, 12, 8, 0.18)' : 'rgba(226, 202, 166, 0.1)';
      context.lineWidth = 0.6 + random();
      context.stroke();
    }
    context.fillStyle = 'rgba(12, 9, 6, 0.6)';
    context.fillRect(batten * width, 0, 2, 256);
  }
  timberMap = finish(context.canvas, true);
  timberNormal = relief(context.canvas, 2);
  return timberMap;
}

/** The timber ceiling of a room, in one shared material. */
export function timberCeiling(): THREE.Material {
  return sharedMaterial(
    'timber-ceiling',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#b79d7d',
        map: timberSlats(),
        normalMap: timberNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.58,
        metalness: 0.03,
        envMapIntensity: 0.3,
      }),
  );
}

let shadowMaterial: THREE.MeshBasicMaterial | null = null;

/** A soft contact shadow: the dark a piece of furniture stands in. */
export function softShadow(): THREE.MeshBasicMaterial | null {
  if (shadowMaterial) return shadowMaterial;
  const context = context2d(128, 128);
  if (!context) return null;
  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(8, 10, 8, 0.46)');
  gradient.addColorStop(0.55, 'rgba(8, 10, 8, 0.22)');
  gradient.addColorStop(1, 'rgba(8, 10, 8, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  shadowMaterial = new THREE.MeshBasicMaterial({
    map: finish(context.canvas, false),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return shadowMaterial;
}

/* -------------------------------------------------------------- painted light */

const gradients = new Map<string, THREE.MeshBasicMaterial>();
const pools = new Map<string, THREE.MeshBasicMaterial>();

/**
 * The pool a recessed downlight throws on the floor. It is painted, not a real
 * light, so a corridor lined with downlights stays cheap on a phone: the fixture
 * is seen, the floor under it is brighter, and no extra shader is compiled.
 */
export function lightPool(hex: string, strength = 0.3): THREE.MeshBasicMaterial {
  const key = `pool-${hex}-${strength}`;
  const cached = pools.get(key);
  if (cached) return cached;
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  const context = context2d(128, 128);
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 63);
    gradient.addColorStop(0, hex);
    gradient.addColorStop(0.4, hex);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    material.map = finish(context.canvas, false);
  } else {
    material.color = new THREE.Color(hex);
  }
  material.opacity = strength;
  pools.set(key, material);
  return material;
}

/**
 * Painted light: the soft wash a cove throws down a wall. It is far cheaper than
 * a fifth real light on a phone, and it holds its shape on every device and in
 * every quality profile, so the walls never go flat.
 */
export function wallWash(hex: string, strength = 0.3): THREE.MeshBasicMaterial {
  const key = `wash-${hex}-${strength}`;
  const cached = gradients.get(key);
  if (cached) return cached;
  const context = context2d(64, 256);
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, hex);
    gradient.addColorStop(0.32, hex);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 256);
    const fade = context.createLinearGradient(0, 0, 64, 0);
    fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
    fade.addColorStop(0.28, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 256);
    context.globalCompositeOperation = 'source-over';
    material.map = finish(context.canvas, false);
    material.opacity = strength;
  } else {
    material.color = new THREE.Color(hex);
    material.opacity = strength * 0.5;
  }
  material.blending = THREE.AdditiveBlending;
  gradients.set(key, material);
  return material;
}

/** The pool of warm light a pendant leaves on the floor beneath it. */
export function floorGlow(hex: string, strength = 0.4): THREE.MeshBasicMaterial {
  const key = `glow-${hex}-${strength}`;
  const cached = gradients.get(key);
  if (cached) return cached;
  const context = context2d(128, 128);
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 62);
    gradient.addColorStop(0, hex);
    gradient.addColorStop(0.4, hex);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    const fade = context.createRadialGradient(64, 64, 4, 64, 64, 62);
    fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
    fade.addColorStop(0.45, 'rgba(0, 0, 0, 0.3)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
    context.globalCompositeOperation = 'source-over';
    material.map = finish(context.canvas, false);
    material.opacity = strength;
  } else {
    material.color = new THREE.Color(hex);
    material.opacity = strength * 0.5;
  }
  material.blending = THREE.AdditiveBlending;
  gradients.set(key, material);
  return material;
}

const emitters = new Map<string, THREE.MeshBasicMaterial>();

const views = new Map<string, THREE.MeshBasicMaterial>();

/**
 * The view beyond a window: a soft sky, a warm horizon, the crowns of distant
 * trees and the haze in front of them, so the glazing looks out on daylight
 * instead of showing one flat panel of colour.
 */
export function skyView(): THREE.MeshBasicMaterial {
  const cached = views.get('sky');
  if (cached) return cached;
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const context = context2d(384, 768);
  if (context) {
    // A soft overcast morning with a warm horizon: layered sky, sun bloom,
    // distant hills, tree crowns and atmospheric haze, so the glazing reads as
    // an outlook rather than a flat poster of two stripes.
    const sky = context.createLinearGradient(0, 0, 0, 768);
    sky.addColorStop(0, '#c8d7df');
    sky.addColorStop(0.28, '#dfe8e9');
    sky.addColorStop(0.48, '#f2eadb');
    sky.addColorStop(0.56, '#f6dfc0');
    sky.addColorStop(0.62, '#c9d1c1');
    sky.addColorStop(0.8, '#93a390');
    sky.addColorStop(1, '#738374');
    context.fillStyle = sky;
    context.fillRect(0, 0, 384, 768);

    const sun = context.createRadialGradient(288, 338, 4, 288, 338, 150);
    sun.addColorStop(0, 'rgba(255, 246, 222, 0.75)');
    sun.addColorStop(0.35, 'rgba(255, 235, 202, 0.26)');
    sun.addColorStop(1, 'rgba(255, 235, 202, 0)');
    context.fillStyle = sun;
    context.fillRect(120, 180, 264, 314);

    const random = ledger(71);
    for (let cloud = 0; cloud < 14; cloud += 1) {
      const cx = random() * 384;
      const cy = 90 + random() * 190;
      const rx = 50 + random() * 110;
      const ry = 14 + random() * 26;
      const fill = context.createRadialGradient(cx, cy, 2, cx, cy, rx);
      fill.addColorStop(0, `rgba(255, 253, 247, ${0.16 + random() * 0.18})`);
      fill.addColorStop(1, 'rgba(255, 253, 247, 0)');
      context.save();
      context.translate(cx, cy);
      context.scale(1, ry / rx);
      context.translate(-cx, -cy);
      context.fillStyle = fill;
      context.beginPath();
      context.arc(cx, cy, rx, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Two distant hill bands, soft enough to stay behind the haze.
    for (const [base, height, tone] of [
      [430, 70, 'rgba(118, 136, 118, 0.35)'],
      [474, 52, 'rgba(94, 114, 96, 0.42)'],
    ] as Array<[number, number, string]>) {
      context.beginPath();
      context.moveTo(0, 540);
      for (let x = 0; x <= 384; x += 24) {
        context.lineTo(x, base - Math.sin((x / 384) * Math.PI * 2 + random()) * height);
      }
      context.lineTo(384, 600);
      context.lineTo(0, 600);
      context.closePath();
      context.fillStyle = tone;
      context.fill();
    }

    const haze = context.createLinearGradient(0, 390, 0, 620);
    haze.addColorStop(0, 'rgba(255, 244, 222, 0)');
    haze.addColorStop(0.55, 'rgba(255, 242, 214, 0.38)');
    haze.addColorStop(1, 'rgba(255, 240, 212, 0.12)');
    context.fillStyle = haze;
    context.fillRect(0, 390, 384, 230);

    for (let crown = 0; crown < 42; crown += 1) {
      const x = random() * 384;
      const y = 480 + random() * 68;
      const radius = 15 + random() * 34;
      const tone = random() > 0.5 ? '78, 96, 78' : '62, 80, 66';
      const shade = context.createRadialGradient(x, y, 1, x, y, radius);
      shade.addColorStop(0, `rgba(${tone}, ${0.38 + random() * 0.24})`);
      shade.addColorStop(1, `rgba(${tone}, 0)`);
      context.fillStyle = shade;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }

    const depth = context.createLinearGradient(0, 520, 0, 768);
    depth.addColorStop(0, 'rgba(238, 234, 222, 0.16)');
    depth.addColorStop(1, 'rgba(225, 225, 212, 0.5)');
    context.fillStyle = depth;
    context.fillRect(0, 520, 384, 248);

    material.map = finish(context.canvas, false);
  } else {
    material.color = new THREE.Color('#cfdae0');
  }
  views.set('sky', material);
  return material;
}

/** A lit surface: a cove strip, a light line, a lit shelf or a lit niche. */
export function litSurface(hex: string, level = 1): THREE.MeshBasicMaterial {
  const key = `lit-${hex}-${level}`;
  const cached = emitters.get(key);
  if (cached) return cached;
  const material = new THREE.MeshBasicMaterial({ color: hex, toneMapped: false });
  material.color.multiplyScalar(0.55 + level * 0.45);
  emitters.set(key, material);
  return material;
}

/* ------------------------------------------------------------------- artwork */

const artMaterials = new Map<string, THREE.Material>();

/** The abstract wash, tinted with the room's own accent. */
export function artFor(accent: string): THREE.Material {
  const cached = artMaterials.get(accent);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: accent,
    map: abstractArt(),
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  artMaterials.set(accent, material);
  return material;
}

/**
 * A floor plane whose texture is mapped in metres measured from the building
 * itself, not from the plane's own corners. Two planes that meet therefore
 * share their joints instead of restarting the pattern, which is what keeps
 * the entrance, the lobby and the corridor one continuous floor.
 *
 * `alongZ` turns the timber a quarter turn, so its planks run down the
 * corridor instead of across it.
 */
export function metricPlane(
  width: number,
  depth: number,
  tile: number,
  centreX: number,
  centreZ: number,
  alongZ = false,
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, depth);
  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index += 1) {
    // The plane is laid flat, so its local +y runs down the building's −z.
    const x = centreX + (uv.getX(index) - 0.5) * width;
    const z = centreZ - (uv.getY(index) - 0.5) * depth;
    if (alongZ) uv.setXY(index, z / tile, x / tile);
    else uv.setXY(index, x / tile, z / tile);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** A plane whose texture repeats every `tile` metres, whatever its size. */
export function tiledPlane(width: number, height: number, tile: number): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  const columns = width / tile;
  const rows = height / tile;
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index, uv.getX(index) * columns, uv.getY(index) * rows);
  }
  uv.needsUpdate = true;
  return geometry;
}

/* ------------------------------------------------------------------- signage */

const titleMaps = new Map<string, THREE.CanvasTexture>();
const titleMaterials = new Map<string, THREE.Material>();

/**
 * The plaque above a door: the room's Persian name alone, set large and backlit.
 * A long name breaks onto two balanced lines so the letters stay generous, and
 * each line carries a dark edge under a bright face, which reads as raised type.
 */
/**
 * The suspended sign of a room, read from either side of the corridor.
 *
 * `back` returns the same plaque as it is seen from behind: the same texture,
 * flipped across its own centre, so the Persian type is never mirror-written
 * on the second face of a hanging sign.
 */
export function titlePanel(key: string, lines: string[], back = false): THREE.Material | null {
  const cacheKey = back ? `${key}-back` : key;
  const cached = titleMaterials.get(cacheKey);
  if (cached) return cached;

  let map = titleMaps.get(key);
  if (!map) {
    const context = context2d(1024, 384);
    if (!context) return null;
    context.fillStyle = '#2a221b';
    context.fillRect(0, 0, 1024, 384);
    const sheen = context.createLinearGradient(0, 0, 1024, 384);
    sheen.addColorStop(0, 'rgba(255, 240, 214, 0.12)');
    sheen.addColorStop(0.55, 'rgba(255, 234, 200, 0.03)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    context.fillStyle = sheen;
    context.fillRect(0, 0, 1024, 384);
    context.strokeStyle = 'rgba(214, 188, 148, 0.55)';
    context.lineWidth = 5;
    context.strokeRect(18, 18, 988, 348);

    context.direction = 'rtl';
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    const font = (pixels: number) => `600 ${pixels}px ${SANS}`;
    let size = 118;
    context.font = font(size);
    const widest = () =>
      lines.reduce((width, line) => Math.max(width, context.measureText(line).width), 0);
    while (widest() > 856 && size > 40) {
      size -= 2;
      context.font = font(size);
    }

    const step = lines.length > 1 ? 132 : 0;
    const start = 192 - step / 2;
    lines.forEach((line, index) => {
      context.fillStyle = 'rgba(10, 8, 6, 0.55)';
      context.fillText(line, 512, start + index * step + 5);
      context.fillStyle = '#f9efdd';
      context.fillText(line, 512, start + index * step);
    });

    map = finish(context.canvas, false);
    titleMaps.set(key, map);
  }

  const face = back ? mirrored(map) : map;
  const material = new THREE.MeshStandardMaterial({
    map: face,
    emissive: '#ffe8c4',
    emissiveMap: face,
    emissiveIntensity: 0.9,
    roughness: 0.5,
    metalness: 0.05,
    envMapIntensity: 0.3,
  });
  titleMaterials.set(cacheKey, material);
  return material;
}

/** The same plaque as the far face of a sign shows it: the type still reads. */
function mirrored(map: THREE.CanvasTexture): THREE.CanvasTexture {
  const flipped = map.clone();
  flipped.repeat.x = -1;
  flipped.offset.x = 1;
  flipped.needsUpdate = true;
  return flipped;
}

/* ------------------------------------------------------------- sign atlas */

let signAtlasTexture: THREE.CanvasTexture | null = null;
let signAtlasMaterialCache: THREE.Material | null = null;

const SIGN_ROW_HEIGHT = 384;
const SIGN_ATLAS_WIDTH = 1024;

/**
 * All eight door plaques baked into one atlas texture and one shared material.
 * Each sign's plane geometry samples only its own row (and the rear face
 * samples it mirrored), so sixteen separate 1024×384 textures and sixteen
 * PBR materials become one texture and one material for the whole building.
 */
export function signFaceMaterial(): THREE.Material | null {
  if (signAtlasMaterialCache) return signAtlasMaterialCache;
  if (!signAtlasTexture) {
    const rows = SIGN_ATLAS_ROOM_ORDER.length;
    const context = context2d(SIGN_ATLAS_WIDTH, SIGN_ROW_HEIGHT * rows);
    if (!context) return null;
    for (let row = 0; row < rows; row += 1) {
      const roomId = SIGN_ATLAS_ROOM_ORDER[row];
      const lines = SIGN_TITLE_LINES[roomId] ?? [];
      const offsetY = row * SIGN_ROW_HEIGHT;
      context.save();
      context.beginPath();
      context.rect(0, offsetY, SIGN_ATLAS_WIDTH, SIGN_ROW_HEIGHT);
      context.clip();
      context.fillStyle = '#2a221b';
      context.fillRect(0, offsetY, SIGN_ATLAS_WIDTH, SIGN_ROW_HEIGHT);
      const sheen = context.createLinearGradient(0, offsetY, SIGN_ATLAS_WIDTH, offsetY + SIGN_ROW_HEIGHT);
      sheen.addColorStop(0, 'rgba(255, 240, 214, 0.12)');
      sheen.addColorStop(0.55, 'rgba(255, 234, 200, 0.03)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
      context.fillStyle = sheen;
      context.fillRect(0, offsetY, SIGN_ATLAS_WIDTH, SIGN_ROW_HEIGHT);
      context.strokeStyle = 'rgba(214, 188, 148, 0.55)';
      context.lineWidth = 5;
      context.strokeRect(18, offsetY + 18, SIGN_ATLAS_WIDTH - 36, SIGN_ROW_HEIGHT - 36);

      context.direction = 'rtl';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const font = (pixels: number) => `600 ${pixels}px ${SANS}`;
      let size = 118;
      context.font = font(size);
      const widest = () =>
        lines.reduce((width, line) => Math.max(width, context.measureText(line).width), 0);
      while (widest() > 856 && size > 40) {
        size -= 2;
        context.font = font(size);
      }
      const step = lines.length > 1 ? 132 : 0;
      const start = offsetY + 192 - step / 2;
      lines.forEach((line, index) => {
        context.fillStyle = 'rgba(10, 8, 6, 0.55)';
        context.fillText(line, 512, start + index * step + 5);
        context.fillStyle = '#f9efdd';
        context.fillText(line, 512, start + index * step);
      });
      context.restore();
    }
    signAtlasTexture = finish(context.canvas, false);
  }
  const material = new THREE.MeshStandardMaterial({
    map: signAtlasTexture,
    emissive: '#ffe8c4',
    emissiveMap: signAtlasTexture,
    emissiveIntensity: 0.9,
    roughness: 0.45,
    metalness: 0.05,
    envMapIntensity: 0.5,
  });
  signAtlasMaterialCache = material;
  return material;
}

/** A plane geometry mapped to one room's row of the shared sign atlas. */
export function signFaceGeometry(
  roomId: string,
  back: boolean,
  width: number,
  height: number,
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, height);
  const rows = SIGN_ATLAS_ROOM_ORDER.length;
  const rowIndex = Math.max(0, SIGN_ATLAS_ROOM_ORDER.indexOf(roomId as (typeof SIGN_ATLAS_ROOM_ORDER)[number]));
  const vMin = 1 - (rowIndex + 1) / rows;
  const vMax = 1 - rowIndex / rows;
  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index += 1) {
    const u = uv.getX(index);
    const v = uv.getY(index);
    uv.setXY(index, back ? 1 - u : u, vMin + v * (vMax - vMin));
  }
  uv.needsUpdate = true;
  return geometry;
}

const welcomeMaps = new Map<string, THREE.CanvasTexture>();
const welcomeMaterials = new Map<string, THREE.Material>();

/** The lobby's welcome plaque, its name set in wide, lit letters. */
export function welcomePanel(key: string, title: string, lang: 'fa' | 'en'): THREE.Material | null {
  const cached = welcomeMaterials.get(key);
  if (cached) return cached;

  let map = welcomeMaps.get(key);
  if (!map) {
    const context = context2d(512, 128);
    if (!context) return null;
    const persian = lang === 'fa';
    context.fillStyle = '#2b231c';
    context.fillRect(0, 0, 512, 128);
    const sheen = context.createLinearGradient(0, 0, 512, 128);
    sheen.addColorStop(0, 'rgba(255, 240, 214, 0.12)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    context.fillStyle = sheen;
    context.fillRect(0, 0, 512, 128);
    context.strokeStyle = 'rgba(211, 184, 143, 0.65)';
    context.lineWidth = 3;
    context.strokeRect(8.5, 8.5, 495, 111);
    context.textBaseline = 'middle';
    context.fillStyle = '#f6ecd9';

    if (persian) {
      context.direction = 'rtl';
      context.textAlign = 'center';
      let size = 36;
      const font = (pixels: number) => `500 ${pixels}px ${SANS}`;
      context.font = font(size);
      while (context.measureText(title).width > 420 && size > 18) {
        size -= 1;
        context.font = font(size);
      }
      context.fillText(title, 256, 56);
    } else {
      context.textAlign = 'left';
      let size = 34;
      const font = (pixels: number) => `500 ${pixels}px ${SERIF}`;
      context.font = font(size);
      const letters = Array.from(title.toUpperCase());
      let width = 0;
      for (const letter of letters) width += context.measureText(letter).width + 9;
      width -= 9;
      if (width > 430) {
        size = Math.max(18, Math.floor((size * 430) / width));
        context.font = font(size);
        width = 0;
        for (const letter of letters) width += context.measureText(letter).width + 9;
        width -= 9;
      }
      let x = 256 - width / 2;
      for (const letter of letters) {
        context.fillText(letter, x, 58);
        x += context.measureText(letter).width + 9;
      }
    }

    context.fillStyle = 'rgba(211, 184, 143, 0.85)';
    context.fillRect(196, 92, 120, 2);
    map = finish(context.canvas, false);
    welcomeMaps.set(key, map);
  }

  const material = new THREE.MeshStandardMaterial({
    map,
    emissive: '#ffe6bd',
    emissiveMap: map,
    emissiveIntensity: 0.62,
    roughness: 0.58,
    metalness: 0.05,
  });
  welcomeMaterials.set(key, material);
  return material;
}

/* --------------------------------------------------------------- environment */

let environmentMap: THREE.Texture | null = null;

/**
 * A warm studio environment in HDR: soft cream ceiling, daylight windows, warm
 * tungsten practicals and a darker warm floor. Values above 1 give marble,
 * bronze, glass and leather real specular glints when three.js pre-filters it
 * into the PMREM reflection map, instead of the flat grey reflections a plain
 * LDR gradient produces on a phone.
 */
export function studioEnvironment(): THREE.Texture | null {
  if (environmentMap) return environmentMap;
  if (typeof document === 'undefined') return null;
  const width = 256;
  const height = 128;
  const data = new Uint16Array(width * height * 4);
  const softboxes: Array<{ u: number; v: number; su: number; sv: number; rgb: [number, number, number] }> = [
    // Large warm ceiling wash and two ceiling practicals.
    { u: 0.5, v: 0.1, su: 0.55, sv: 0.11, rgb: [1.25, 1.14, 0.96] },
    { u: 0.22, v: 0.24, su: 0.1, sv: 0.2, rgb: [3.8, 3.25, 2.35] },
    { u: 0.72, v: 0.22, su: 0.09, sv: 0.18, rgb: [3.1, 2.75, 2.15] },
    // The cold, bright daylight window on one side.
    { u: 0.04, v: 0.42, su: 0.08, sv: 0.17, rgb: [2.9, 3.35, 3.8] },
    { u: 0.96, v: 0.42, su: 0.08, sv: 0.17, rgb: [2.9, 3.35, 3.8] },
    // A soft warm floor bounce and a cool rim for separation.
    { u: 0.5, v: 0.86, su: 0.7, sv: 0.16, rgb: [0.34, 0.27, 0.19] },
    { u: 0.38, v: 0.5, su: 0.3, sv: 0.25, rgb: [0.42, 0.4, 0.35] },
  ];
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      // Base vertical gradient: warm cream above, warm shadow below.
      let r: number;
      let g: number;
      let b: number;
      if (v < 0.5) {
        const t = v / 0.5;
        r = 0.58 - t * 0.26;
        g = 0.54 - t * 0.25;
        b = 0.47 - t * 0.23;
      } else {
        const t = (v - 0.5) / 0.5;
        r = 0.32 - t * 0.26;
        g = 0.29 - t * 0.24;
        b = 0.24 - t * 0.2;
      }
      for (const box of softboxes) {
        let du = Math.abs(u - box.u);
        du = Math.min(du, 1 - du);
        const dv = Math.abs(v - box.v);
        const fu = Math.max(0, 1 - (du / box.su) ** 2);
        const fv = Math.max(0, 1 - (dv / box.sv) ** 2);
        const falloff = fu * fu * fv * fv;
        if (falloff <= 0) continue;
        r += box.rgb[0] * falloff;
        g += box.rgb[1] * falloff;
        b += box.rgb[2] * falloff;
      }
      const index = (y * width + x) * 4;
      data[index] = THREE.DataUtils.toHalfFloat(r);
      data[index + 1] = THREE.DataUtils.toHalfFloat(g);
      data[index + 2] = THREE.DataUtils.toHalfFloat(b);
      data[index + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  environmentMap = texture;
  return environmentMap;
}

/**
 * One-step-at-a-time warm-up for the procedural finish maps. The scene runs
 * these in idle slices while the visitor is still in reception, so opening a
 * room does not pay for canvas painting and texture uploads on its first frame.
 */
export function finishWarmupSteps(): Array<() => void> {
  return [
    () => void oakPlanks(),
    () => void parquet(),
    () => void travertine(),
    () => void marble(),
    () => void microcement(),
    () => void plaster(),
    () => void walnutVeneer(),
    () => void felt(),
    () => void upholsteryWeave(),
    () => void leather(),
    () => void rugWeave(),
    () => void ceramic(),
    () => void brushedMetal(),
    () => void abstractArt(),
    () => void timberSlats(),
    () => void skyView(),
    () => void studioEnvironment(),
  ];
}
