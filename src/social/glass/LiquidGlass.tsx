import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './glass.css';

/*
 * MINDVERSE SOCIAL — the Liquid Glass surface system.
 *
 * Scope: the Social Media module only. Nothing here is imported by the clinic,
 * the rooms, the corridor, the AI consultants or the main navigation, and no
 * global token or global class is touched: the styles are namespaced mvg- and live
 * in ./glass.css, which only this file imports.
 *
 * Source: the optics follow the reference implementation in
 * pedrammokarrami/Hamid-ravanplus-social (src/components/ds/LiquidGlass.tsx and
 * the .mv-liquid-surface rules in its src/index.css). What is reused is the
 * technique: a masked 1 px Fresnel rim, a pointer-tracked specular radial and a
 * layered holo panel. The motion primitives are recreated here on Motion rather
 * than imported, because their originals live outside this repository.
 */

/* --------------------------------------------------------------- motion */

const OPTICAL = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = { type: 'spring', stiffness: 460, damping: 32, mass: 0.6 } as const;
export const SPRING_SPATIAL = { type: 'spring', stiffness: 210, damping: 26, mass: 0.9 } as const;
export const EASE_OPTICAL = OPTICAL;

/** Respects the system's reduced-motion setting for every surface here. */
function reducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The pointer's position, as percentages of the surface, written straight to CSS
 * custom properties. No re-render per pointer move: the browser interpolates the
 * highlight itself, which is what keeps this cheap on a phone.
 */
function usePointerLight() {
  const ref = useRef<HTMLDivElement | null>(null);
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    element.style.setProperty('--mvg-px', `${x.toFixed(1)}%`);
    element.style.setProperty('--mvg-py', `${y.toFixed(1)}%`);
    element.style.setProperty('--mvg-glow', '0.85');
  };
  const onPointerLeave = () => {
    ref.current?.style.setProperty('--mvg-glow', '0.45');
  };
  return { ref, onPointerMove, onPointerLeave };
}

export type GlassTier = 'thin' | 'regular' | 'thick';

export function GlassSurface({
  children,
  tier = 'regular',
  holographic = false,
  interactive = true,
  className = '',
}: {
  children: React.ReactNode;
  tier?: GlassTier;
  holographic?: boolean;
  interactive?: boolean;
  className?: string;
}) {
  const { ref, onPointerMove, onPointerLeave } = usePointerLight();
  const tierClass = tier === 'thin' ? 'mvg-thin' : tier === 'thick' ? 'mvg-thick' : 'mvg-regular';
  return (
    <div
      ref={ref}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerLeave={interactive ? onPointerLeave : undefined}
      className={`mvg-surface ${tierClass} ${holographic ? 'mvg-holo' : ''} rounded-2xl ${className}`}
    >
      {children}
    </div>
  );
}

export function HolographicPanel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <GlassSurface tier="regular" holographic className={className}>
      {children}
    </GlassSurface>
  );
}

/** A card that tilts a few degrees towards the pointer, like a physical panel. */
export function GlassCard({
  children,
  tier = 'regular',
  tilt = false,
  holographic = false,
  className = '',
}: {
  children: React.ReactNode;
  tier?: GlassTier;
  tilt?: boolean;
  holographic?: boolean;
  className?: string;
}) {
  const calm = reducedMotion();
  const rotateX = useSpring(useMotionValue(0), SPRING_SNAPPY);
  const rotateY = useSpring(useMotionValue(0), SPRING_SNAPPY);
  const transform = useMotionTemplate`perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!tilt || calm) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(px * 5);
    rotateX.set(-py * 5);
  };
  const onPointerLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  const surface = (
    <GlassSurface tier={tier} holographic={holographic} className={`h-full ${className}`}>
      {children}
    </GlassSurface>
  );

  if (!tilt || calm) return surface;

  return (
    <motion.div
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      style={{ transform }}
      className="h-full"
    >
      {surface}
    </motion.div>
  );
}

/**
 * The button hierarchy of the social module: one primary glass button per view,
 * quieter secondaries, circular icon buttons, and a floating action button. The
 * press is a spring, not a fade.
 */
export function GlassButton({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'icon';
  size?: 'sm' | 'md' | 'lg';
}) {
  const calm = reducedMotion();
  const sizeClass =
    variant === 'icon'
      ? 'h-11 w-11 justify-center'
      : size === 'sm'
        ? 'min-h-[36px] px-3.5 py-2 text-xs'
        : size === 'lg'
          ? 'min-h-[46px] px-6 py-3 text-sm'
          : 'min-h-[42px] px-4 py-2.5 text-xs sm:text-sm';

  const variantClass =
    variant === 'primary'
      ? 'mvg-surface mvg-holo text-[#04121c] font-semibold'
      : variant === 'icon'
        ? 'mvg-surface mvg-thin text-[#d6f1ff]'
        : variant === 'ghost'
          ? 'text-[#9aa6b8] hover:text-[#f4f7fb]'
          : 'mvg-surface mvg-thin text-[#f4f7fb]';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled || calm ? undefined : { scale: 0.965 }}
      whileHover={disabled || calm ? undefined : { y: -1 }}
      transition={SPRING_SNAPPY}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${sizeClass} ${variantClass} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

/** A floating glass bar: the social navigation lives on it. */
export function GlassNavigation({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <GlassSurface tier="thin" interactive={false} className={`rounded-full px-2.5 py-1.5 ${className}`}>
      {children}
    </GlassSurface>
  );
}

/** Tabs with a single glass lens that slides between them. */
export function GlassTab<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  className = '',
  label,
}: {
  items: readonly { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
  label?: string;
}) {
  const calm = reducedMotion();
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`mvg-surface mvg-thin inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1 ${className}`}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative min-h-[36px] shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              active ? 'text-[#04121c]' : 'text-[#9aa6b8] hover:text-[#f4f7fb]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={calm ? { duration: 0 } : SPRING_SNAPPY}
                className="absolute inset-0 rounded-xl bg-[#d6f1ff] shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className={`text-[11px] tabular-nums ${active ? 'opacity-70' : 'text-[#7cc6ee]'}`}>
                  {item.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function GlassInput({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full min-w-0 rounded-2xl bg-white/[0.06] px-4 py-2.5 text-sm text-[#f4f7fb] transition placeholder:text-[#9aa6b8] focus:ring-2 focus:ring-[#7cc6ee]/55 focus:outline-none ${className}`}
    />
  );
}

export function GlassModal({
  open,
  onClose,
  title,
  maxWidthClass = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const calm = reducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: calm ? 0 : 0.2, ease: OPTICAL }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Dialog'}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={calm ? { duration: 0 } : SPRING_SPATIAL}
            onClick={(event) => event.stopPropagation()}
            className={`w-full ${maxWidthClass}`}
          >
            <GlassSurface tier="thick" holographic className="max-h-[88vh] overflow-y-auto p-6 md:p-7">
              {title && (
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="text-lg font-semibold tracking-tight text-[#f4f7fb]">{title}</h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={`Close ${title}`}
                    className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full transition hover:bg-white/10"
                  >
                    <X className="h-4 w-4 text-[#d6f1ff]" aria-hidden="true" />
                  </button>
                </div>
              )}
              {children}
            </GlassSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** A drawer that emerges from its own edge on a spring, not a fade. */
export function GlassDrawer({
  open,
  onClose,
  title,
  side = 'right',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'right' | 'bottom';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const calm = reducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: calm ? 0 : 0.22 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex bg-black/50 backdrop-blur-sm ${
            side === 'bottom' ? 'items-end justify-center' : 'justify-end'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={side === 'bottom' ? { y: '100%' } : { x: '100%' }}
            animate={side === 'bottom' ? { y: 0 } : { x: 0 }}
            exit={side === 'bottom' ? { y: '100%' } : { x: '100%' }}
            transition={calm ? { duration: 0 } : SPRING_SPATIAL}
            onClick={(event) => event.stopPropagation()}
            className={side === 'bottom' ? 'max-h-[84vh] w-full max-w-2xl' : 'h-full w-full max-w-md'}
          >
            <GlassSurface
              tier="thick"
              className={`flex h-full flex-col ${
                side === 'bottom' ? 'rounded-t-3xl rounded-b-none' : 'rounded-l-3xl rounded-r-none'
              }`}
            >
              <div className="flex items-center justify-between px-6 py-4">
                <h2 className="text-base font-semibold tracking-tight text-[#f4f7fb]">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={`Close ${title}`}
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full transition hover:bg-white/10"
                >
                  <X className="h-4 w-4 text-[#d6f1ff]" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 pb-6">{children}</div>
            </GlassSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** A menu that grows out of its trigger. */
export function GlassMenu({
  open,
  onClose,
  align = 'right',
  children,
}: {
  open: boolean;
  onClose: () => void;
  align?: 'left' | 'right';
  children: React.ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const calm = reducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, scale: 0.92, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -4 }}
          transition={{ duration: calm ? 0 : 0.16, ease: OPTICAL }}
          className={`absolute z-40 mt-1.5 min-w-[210px] ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          <GlassSurface tier="thick" className="rounded-2xl p-2">
            {children}
          </GlassSurface>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function GlassTooltip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      <AnimatePresence>
        {visible && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 2 }}
            transition={{ duration: 0.14 }}
            className="mvg-surface mvg-thick pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 rounded-xl px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-[#f4f7fb]"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** A control that floats in the social space, on its own depth layer. */
export function SpatialFloatingControl({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`mvg-scope pointer-events-auto fixed right-4 bottom-24 z-30 sm:right-6 ${className}`}>
      <GlassButton variant="icon" className="shadow-[0_18px_40px_-12px_rgba(0,0,0,0.65)]" aria-label="New post">
        {children}
      </GlassButton>
    </div>
  );
}


/* ------------------------------------------------------------ refraction */

/** Whether this browser can refract a backdrop with an SVG filter. */
export function useBackdropRefraction(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) return;
    // Safari refracts a backdrop through an SVG filter; Chromium accepts the
    // property and ignores the reference, so it is asked directly.
    setSupported(
      CSS.supports('backdrop-filter', 'url("#mvg-refract")') ||
        CSS.supports('-webkit-backdrop-filter', 'url("#mvg-refract")'),
    );
  }, []);
  return supported;
}

/**
 * The displacement filter itself, defined once in the document.
 *
 * Two turbulent fields displace the pixels that pass through them: a low-frequency
 * one for the slow warp of a thick pane, and a fine one for the optical ripple
 * across an edge. `scale` is the amount of displacement in pixels, so a surface
 * can ask for a gentle pane or a heavy lens.
 */
export function GlassRefractionDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className="pointer-events-none absolute h-0 w-0 overflow-hidden"
    >
      <defs>
        <filter id="mvg-refract" x="-15%" y="-15%" width="130%" height="130%" colorInterpolationFilters="sRGB">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.006 0.012"
            numOctaves={2}
            seed={11}
            result="pane"
          />
          <feGaussianBlur in="pane" stdDeviation="1.6" result="softPane" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softPane"
            scale={16}
            xChannelSelector="R"
            yChannelSelector="G"
            result="warped"
          />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.09"
            numOctaves={1}
            seed={3}
            result="ripple"
          />
          <feDisplacementMap
            in="warped"
            in2="ripple"
            scale={2.4}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * A pane that refracts what is behind it.
 *
 * Two layers, because browsers differ: `mvg-refract-back` asks the backdrop
 * itself to be displaced, which Safari does and Chromium ignores, so the glass
 * there is the filtered surface on its own; `mvg-refract-front` displaces a thin
 * highlight sheet inside the pane, which every browser renders, so the surface has
 * a visibly warped specular streak rather than a flat tint. Both are fall back
 * safe: if the filter is missing the browser simply paints the layer flat.
 */
export function RefractionPane({
  children,
  strength = 'regular',
  className = '',
}: {
  children: React.ReactNode;
  strength?: 'soft' | 'regular' | 'heavy';
  className?: string;
}) {
  const refracts = useBackdropRefraction();
  const strengthClass =
    strength === 'soft' ? 'mvg-refract-soft' : strength === 'heavy' ? 'mvg-refract-heavy' : '';
  return (
    <div
      className={`mvg-surface mvg-refract-front ${refracts ? 'mvg-refract-back' : ''} ${strengthClass} ${className}`}
    >
      <span aria-hidden="true" className="mvg-layer mvg-refract-sheet" />
      {children}
    </div>
  );
}
