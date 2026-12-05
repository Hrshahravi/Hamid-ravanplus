export type QualityProfile = 'high' | 'balanced' | 'low' | 'accessible';

export interface QualitySettings {
  profile: QualityProfile;
  dpr: [number, number];
  shadows: boolean;
  motes: number;
  antialias: boolean;
}

/**
 * Detects WebGL in a throwaway canvas so a missing or blocked context never
 * reaches React Three Fiber. Returns false on every failure path.
 */
export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl');
    return Boolean(context);
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Picks the cheapest profile that still looks right. Anything uncertain
 * (no WebGL, reduced motion, few cores, little memory) falls back to a 2D
 * backdrop instead of guessing.
 */
export function detectQualityProfile(): QualityProfile {
  if (typeof window === 'undefined') return 'accessible';
  if (prefersReducedMotion()) return 'accessible';
  if (!isWebGLAvailable()) return 'accessible';

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const smallScreen = window.matchMedia('(max-width: 768px)').matches;

  if (memory <= 2 || cores <= 2) return 'low';
  if (coarsePointer || smallScreen) return 'balanced';
  return 'high';
}

export const QUALITY_SETTINGS: Record<QualityProfile, QualitySettings> = {
  high: { profile: 'high', dpr: [1, 1.75], shadows: true, motes: 900, antialias: true },
  balanced: { profile: 'balanced', dpr: [1, 1.4], shadows: false, motes: 340, antialias: true },
  low: { profile: 'low', dpr: [0.8, 1], shadows: false, motes: 120, antialias: false },
  accessible: { profile: 'accessible', dpr: [1, 1], shadows: false, motes: 0, antialias: false },
};
