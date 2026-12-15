import React, { useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { EASE_OPTICAL, SPRING_SNAPPY, SPRING_SPATIAL } from './motionEngine';

/**
 * Adapted cleanly from ibelick/motion-primitives (MIT License):
 * Shared-element fluid optical lens sliding smoothly across active tabs or nav items.
 */
export const SpringAnimatedLens: React.FC<{
  layoutId: string;
  className?: string;
}> = ({ layoutId, className = '' }) => (
  <motion.span
    layoutId={layoutId}
    transition={SPRING_SNAPPY}
    aria-hidden="true"
    className={`absolute inset-0 rounded-[inherit] pointer-events-none ${className}`}
  />
);

/**
 * Adapted cleanly from ibelick/motion-primitives Tilt (MIT License):
 * Responsive spatial depth tilt driven by mouse coordinates with silky spring settling.
 */
export const PerspectiveTilt: React.FC<{
  children: React.ReactNode;
  disabled?: boolean;
  rotationFactor?: number;
  className?: string;
}> = ({ children, disabled = false, rotationFactor = 5, className = '' }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const springX = useSpring(x, { stiffness: 260, damping: 28 });
  const springY = useSpring(y, { stiffness: 260, damping: 28 });

  const rotateX = useTransform(springY, [-0.5, 0.5], [rotationFactor, -rotationFactor]);
  const rotateY = useTransform(springX, [-0.5, 0.5], [-rotationFactor, rotationFactor]);

  const transform = useMotionTemplate`perspective(920px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPos = (e.clientX - rect.left) / rect.width - 0.5;
    const yPos = (e.clientY - rect.top) / rect.height - 0.5;
    x.set(xPos);
    y.set(yPos);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  if (disabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ transformStyle: 'preserve-3d', transform }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Shared-element container morphing Club Cards -> Club Home or Inbox -> Full Chat.
 */
export const MorphingSurface: React.FC<{
  layoutId?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ layoutId, children, className = '' }) => (
  <motion.div
    layoutId={layoutId}
    transition={SPRING_SPATIAL}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Cinematic scene cross-morph transition wrapper for top-level views.
 */
export const SceneTransition: React.FC<{
  sceneKey: string;
  calmMode?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ sceneKey, calmMode = false, children, className = '' }) => (
  <motion.div
    key={sceneKey}
    initial={calmMode ? false : { opacity: 0.94, y: 5 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: calmMode ? 0.08 : 0.16, ease: EASE_OPTICAL }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Staggered phrase/section reveal aligned with compositor-only opacity + transform.
 */
export const RevealSection: React.FC<{
  children: React.ReactNode;
  delay?: number;
  calmMode?: boolean;
  className?: string;
}> = ({ children, delay = 0, calmMode = false, className = '' }) => (
  <motion.div
    initial={calmMode ? { opacity: 1 } : { opacity: 0.9, y: 10 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.04 }}
    transition={{ duration: calmMode ? 0.1 : 0.32, delay: calmMode ? 0 : delay, ease: EASE_OPTICAL }}
    className={className}
  >
    {children}
  </motion.div>
);
