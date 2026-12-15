import gsap from 'gsap';

/**
 * MINDVERSE 2.0 — Centralized Motion & Choreography Engine
 * Normalized optical curves calibrated to HasibM + Apple VisionOS timing budgets.
 */

export const EASE_OPTICAL = [0.22, 1, 0.36, 1] as const;

export const SPRING_SPATIAL = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 32,
};

export function prefersReducedMotion(calmMode: boolean): boolean {
  if (calmMode) return true;
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

/**
 * Staggers storyboard hero elements cleanly inside gsap.context().
 * Always preserves immediate DOM reachability without blocking interactivity.
 */
export function runStoryboardEntrance(
  rootEl: HTMLElement | null,
  selector: string,
  calmMode: boolean
): () => void {
  if (!rootEl || prefersReducedMotion(calmMode)) return () => {};

  const ctx = gsap.context(() => {
    const targets = gsap.utils.toArray<HTMLElement>(selector);
    if (!targets.length) return;
    gsap.fromTo(
      targets,
      { opacity: 1, y: 8, scale: 0.994 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.3,
        stagger: 0.035,
        ease: 'power3.out',
        clearProps: 'transform',
      }
    );
  }, rootEl);

  return () => ctx.revert();
}

/**
 * Animates Club Level-2 / Level-3 panel reveals when morphing into a Club Space.
 */
export function runClubSpaceReveal(
  rootEl: HTMLElement | null,
  selector: string,
  calmMode: boolean
): () => void {
  if (!rootEl || prefersReducedMotion(calmMode)) return () => {};

  const ctx = gsap.context(() => {
    const targets = gsap.utils.toArray<HTMLElement>(selector);
    if (!targets.length) return;
    gsap.fromTo(
      targets,
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.44,
        stagger: 0.055,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      }
    );
  }, rootEl);

  return () => ctx.revert();
}
