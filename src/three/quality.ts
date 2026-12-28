export type QualityProfile = 'high' | 'balanced' | 'low' | 'accessible';

export interface QualitySettings {
  profile: QualityProfile;
  dpr: [number, number];
  /** Multiplier on the device pixel ratio, so a weaker profile costs less GPU. */
  renderScale: number;
  shadows: boolean;
  /** Shadow map edge, chosen per profile so mobile shadows stay affordable. */
  shadowMapSize: number;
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
  high: {
    profile: 'high',
    dpr: [1, 1.75],
    renderScale: 1,
    shadows: true,
    shadowMapSize: 2048,
    motes: 900,
    antialias: true,
  },
  // Phones keep soft shadows and material reflections: one 1024 shadow map is
  // affordable in the shared clinic scene and prevents the flat, ungrounded
  // mobile look. Resolution still adapts through QualityWatcher.
  balanced: {
    profile: 'balanced',
    dpr: [0.75, 1.4],
    renderScale: 0.85,
    shadows: true,
    shadowMapSize: 1024,
    motes: 340,
    antialias: true,
  },
  low: {
    profile: 'low',
    dpr: [0.6, 1],
    renderScale: 0.7,
    shadows: false,
    shadowMapSize: 512,
    motes: 120,
    antialias: false,
  },
  accessible: {
    profile: 'accessible',
    dpr: [1, 1],
    renderScale: 1,
    shadows: false,
    shadowMapSize: 512,
    motes: 0,
    antialias: false,
  },
};

/** The pixel ratio the renderer should use for a profile on this device. */
export function renderPixelRatio(profile: QualityProfile, devicePixelRatio: number): number {
  const settings = QUALITY_SETTINGS[profile];
  const device = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(settings.dpr[1], Math.max(settings.dpr[0], device * settings.renderScale));
}

/** How long each performance window lasts before the profile may change. */
export const QUALITY_SAMPLE_SECONDS = 2;
const DOWNGRADE_FPS = 48;
const UPGRADE_FPS = 58;
const DOWNGRADE_STREAK = 2;
const UPGRADE_STREAK = 5;

const RENDER_ORDER: Array<Exclude<QualityProfile, 'accessible'>> = ['low', 'balanced', 'high'];

export interface QualityState {
  profile: QualityProfile;
  downgrades: number;
  upgrades: number;
}

export function initialQualityState(profile: QualityProfile): QualityState {
  return { profile, downgrades: 0, upgrades: 0 };
}

/**
 * Chooses the next profile from one measured FPS window. Hysteresis keeps it
 * calm: several slow windows are needed to drop a level, and many comfortable
 * ones to climb, so the picture never flickers between profiles.
 */
export function nextQualityState(state: QualityState, fps: number): QualityState {
  if (state.profile === 'accessible' || !Number.isFinite(fps)) return state;

  const index = RENDER_ORDER.indexOf(state.profile as Exclude<QualityProfile, 'accessible'>);
  const downgrades = fps < DOWNGRADE_FPS ? state.downgrades + 1 : 0;
  const upgrades = fps >= UPGRADE_FPS ? state.upgrades + 1 : 0;

  if (downgrades >= DOWNGRADE_STREAK && index > 0) {
    return { profile: RENDER_ORDER[index - 1], downgrades: 0, upgrades: 0 };
  }
  if (upgrades >= UPGRADE_STREAK && index < RENDER_ORDER.length - 1) {
    return { profile: RENDER_ORDER[index + 1], downgrades: 0, upgrades: 0 };
  }
  return { profile: state.profile, downgrades, upgrades };
}
