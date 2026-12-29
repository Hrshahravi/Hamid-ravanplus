import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  ADAPTIVE_SCALE_MAX,
  ADAPTIVE_TARGET_MS,
  QUALITY_SAMPLE_SECONDS,
  adaptivePixelRatio,
  initialQualityState,
  nextAdaptiveScale,
  nextQualityState,
  renderPixelRatio,
  type QualityProfile,
  type QualityState,
} from './quality';

/**
 * Keeps the renderer's pixel ratio in step with the active profile and, on top
 * of that, adapts it smoothly to measured frame time. The profile ratio is not
 * globally lowered: a device that holds its budget runs at the profile's own
 * resolution, and only a device missing the budget trades a little resolution
 * in 0.5-second steps to protect frame pacing.
 */
export function RenderScaleSync({ profile }: { profile: QualityProfile }) {
  const setDpr = useThree((state) => state.setDpr);
  const scale = useRef(1);
  const elapsed = useRef(0);
  const frameSum = useRef(0);
  const frameCount = useRef(0);
  const cooldown = useRef(0);

  useEffect(() => {
    const devicePixelRatio =
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    scale.current = 1;
    elapsed.current = 0;
    frameSum.current = 0;
    frameCount.current = 0;
    cooldown.current = 0;
    setDpr(renderPixelRatio(profile, devicePixelRatio));
  }, [profile, setDpr]);

  useFrame((_, delta) => {
    if (profile === 'accessible' || !Number.isFinite(delta) || delta <= 0) return;
    if (cooldown.current > 0) {
      cooldown.current = Math.max(0, cooldown.current - delta);
      return;
    }
    elapsed.current += delta;
    frameSum.current += Math.min(delta * 1000, 400);
    frameCount.current += 1;
    // Wait for enough frames as well as time, so a slow 2–5 fps moment cannot
    // trigger a resize on every frame and thrash the renderer.
    if (elapsed.current < 0.8 || frameCount.current < 12) return;
    const avgMs = frameSum.current / Math.max(1, frameCount.current);
    elapsed.current = 0;
    frameSum.current = 0;
    frameCount.current = 0;
    const next = nextAdaptiveScale(scale.current, avgMs, ADAPTIVE_TARGET_MS[profile]);
    if (Math.abs(next - scale.current) < 0.015) return;
    scale.current = next;
    cooldown.current = 0.75;
    const devicePixelRatio =
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    setDpr(adaptivePixelRatio(profile, devicePixelRatio, next));
    if (next >= ADAPTIVE_SCALE_MAX) scale.current = 1;
  });

  return null;
}

/**
 * Measures settled two-second windows and proposes one profile step at a time.
 * It uses the same hysteresis as the sanctuary, so a busy first frame or one
 * slow window never makes the avatar flicker between pixel ratios.
 */
export function QualityWatcher({
  profile,
  onChange,
  enabled = true,
}: {
  profile: Exclude<QualityProfile, 'accessible'>;
  onChange: (profile: Exclude<QualityProfile, 'accessible'>) => void;
  enabled?: boolean;
}) {
  const state = useRef<QualityState>(initialQualityState(profile));
  const frames = useRef(0);
  const seconds = useRef(0);

  useEffect(() => {
    state.current = initialQualityState(profile);
    frames.current = 0;
    seconds.current = 0;
  }, [profile]);

  useFrame((_, delta) => {
    if (!enabled) return;
    frames.current += 1;
    seconds.current += delta;
    if (seconds.current < QUALITY_SAMPLE_SECONDS) return;
    const fps = frames.current / seconds.current;
    frames.current = 0;
    seconds.current = 0;
    const next = nextQualityState(state.current, fps);
    state.current = next;
    if (next.profile !== profile) {
      onChange(next.profile as Exclude<QualityProfile, 'accessible'>);
    }
  });

  return null;
}
