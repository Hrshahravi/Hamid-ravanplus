import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  QUALITY_SAMPLE_SECONDS,
  initialQualityState,
  nextQualityState,
  renderPixelRatio,
  type QualityProfile,
  type QualityState,
} from './quality';

/** Keeps a live renderer's pixel ratio in step with the active profile. */
export function RenderScaleSync({ profile }: { profile: QualityProfile }) {
  const setDpr = useThree((state) => state.setDpr);
  useEffect(() => {
    const devicePixelRatio =
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    setDpr(renderPixelRatio(profile, devicePixelRatio));
  }, [profile, setDpr]);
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
