import { SpatialDirection } from '../types/mindsync';

export interface SpatialPosition {
  x: number;
  y: number;
  z: number;
}

/** Azimuth for each preset: 0° in front, 90° right, 180° behind, 270° left. */
export const BASE_AZIMUTH: Record<SpatialDirection, number> = {
  front: 0,
  right: 90,
  back: 180,
  left: 270,
  above: 0,
  below: 180,
};

/**
 * Cutoff for the breathing lowpass: 900 Hz at the relaxed scale (1), rising to
 * about 1116 Hz at the full scale (1.18), so the sound swells with the breath.
 */
export function breathCutoffHz(scale: number): number {
  const safe = Number.isFinite(scale) ? Math.min(1.18, Math.max(1, scale)) : 1;
  return 900 + (safe - 1) * 1200;
}

const round = (value: number): number => Number(value.toFixed(3));

/**
 * Real Web Audio 3D placement: the listener sits at the origin facing -Z, which
 * is Three.js and Web Audio's convention. `above` and `below` add a vertical
 * offset on Y so an HRTF panner can place the sound overhead or beneath.
 *
 * An explicit azimuth wins; without one, the direction's own preset is used.
 */
export function spatialPositionFor(
  direction: SpatialDirection,
  azimuthDeg?: number,
  distance = 3,
): SpatialPosition {
  const rawAzimuth =
    azimuthDeg !== undefined && Number.isFinite(azimuthDeg)
      ? azimuthDeg
      : BASE_AZIMUTH[direction];
  const azimuth = ((rawAzimuth % 360) + 360) % 360;
  const rad = (azimuth * Math.PI) / 180;
  const elevation = direction === 'above' ? 1 : direction === 'below' ? -1 : 0;

  return {
    x: round(Math.sin(rad) * distance),
    y: round(elevation * distance * 0.6),
    z: round(-Math.cos(rad) * distance),
  };
}
