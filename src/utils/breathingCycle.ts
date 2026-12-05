/**
 * One source of truth for the 4-2-6 breathing pattern. The 2D orb, the 3D orb
 * and the breathing sound all read these functions, so they cannot drift apart.
 *
 * Inhale 4s · hold 2s · exhale 6s — one cycle is 12 seconds.
 */
export const BREATH_PHASE_SECONDS = { inhale: 4, hold: 2, exhale: 6 } as const;

export const BREATH_CYCLE_SECONDS =
  BREATH_PHASE_SECONDS.inhale + BREATH_PHASE_SECONDS.hold + BREATH_PHASE_SECONDS.exhale;

export type BreathPhaseKey = 'Inhale' | 'Hold' | 'Exhale';

const MIN_SCALE = 1;
const MAX_SCALE = 1.18;

const wrap = (elapsedSeconds: number): number => {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return elapsedSeconds % BREATH_CYCLE_SECONDS;
};

export function breathPhase(elapsedSeconds: number): BreathPhaseKey {
  const t = wrap(elapsedSeconds);
  if (t < BREATH_PHASE_SECONDS.inhale) return 'Inhale';
  if (t < BREATH_PHASE_SECONDS.inhale + BREATH_PHASE_SECONDS.hold) return 'Hold';
  return 'Exhale';
}

/** Progress inside the current phase, 0 → 1. */
export function breathPhaseProgress(elapsedSeconds: number): number {
  const t = wrap(elapsedSeconds);
  const { inhale, hold } = BREATH_PHASE_SECONDS;
  if (t < inhale) return t / inhale;
  if (t < inhale + hold) return (t - inhale) / hold;
  return (t - inhale - hold) / BREATH_PHASE_SECONDS.exhale;
}

/**
 * Orb scale at a moment in the cycle: grows over the inhale, stays at its
 * widest during the hold and shrinks over the exhale, continuously.
 */
export function breathScale(elapsedSeconds: number): number {
  const t = wrap(elapsedSeconds);
  const span = MAX_SCALE - MIN_SCALE;
  const { inhale, hold } = BREATH_PHASE_SECONDS;
  if (t < inhale) return MIN_SCALE + span * (t / inhale);
  if (t < inhale + hold) return MAX_SCALE;
  return MAX_SCALE - span * ((t - inhale - hold) / BREATH_PHASE_SECONDS.exhale);
}

/** How many complete cycles have finished. */
export function breathCycles(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return Math.floor(elapsedSeconds / BREATH_CYCLE_SECONDS);
}
