import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { EASE_OPTICAL, SPRING_SNAPPY, SPRING_SPATIAL } from '../../motion/motionEngine';
import { faCount } from '../../fa';
import { PerspectiveTilt, SpringAnimatedLens } from '../../motion/MotionPrimitives';

export type GlassTier = 'thin' | 'regular' | 'thick';

function usePointerLight() {
  const ref = useRef<HTMLDivElement | null>(null);
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mv-px', `${x.toFixed(1)}%`);
    el.style.setProperty('--mv-py', `${y.toFixed(1)}%`);
    el.style.setProperty('--mv-glow-opacity', '0.85');
  };
  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--mv-glow-opacity', '0.45');
  };
  return { ref, handlePointerMove, handlePointerLeave };
}

export const GlassSurface: React.FC<{
  children: React.ReactNode;
  tier?: GlassTier;
  holographic?: boolean;
  interactive?: boolean;
  reticle?: boolean;
  className?: string;
}> = ({
  children,
  tier = 'regular',
  holographic = false,
  interactive = true,
  reticle = false,
  className = '',
}) => {
  const { ref, handlePointerMove, handlePointerLeave } = usePointerLight();
  const tierClass =
    tier === 'thin'
      ? 'mv-glass-thin'
      : tier === 'thick'
      ? 'mv-glass-thick'
      : 'mv-glass-regular';

  return (
    <div
      ref={ref}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? handlePointerLeave : undefined}
      className={`mv-liquid-surface ${tierClass} ${holographic ? 'mv-holo-panel' : ''} ${
        reticle ? 'mv-reticle' : ''
      } rounded-3xl ${className}`}
    >
      {children}
    </div>
  );
};

export const HolographicPanel: React.FC<{
  children: React.ReactNode;
  className?: string;
  reticle?: boolean;
}> = ({ children, className = '', reticle = false }) => (
  <GlassSurface tier="regular" holographic reticle={reticle} className={className}>
    {children}
  </GlassSurface>
);

export const GlassCard: React.FC<{
  children: React.ReactNode;
  tier?: GlassTier;
  tilt?: boolean;
  calmMode?: boolean;
  holographic?: boolean;
  reticle?: boolean;
  className?: string;
}> = ({
  children,
  tier = 'regular',
  tilt = false,
  calmMode = false,
  holographic = false,
  reticle = false,
  className = '',
}) => {
  const surface = (
    <GlassSurface
      tier={tier}
      holographic={holographic}
      reticle={reticle}
      className={className}
    >
      {children}
    </GlassSurface>
  );

  if (tilt && !calmMode) {
    return (
      <PerspectiveTilt rotationFactor={4} className="h-full">
        {surface}
      </PerspectiveTilt>
    );
  }
  return surface;
};

export const GlassButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
  }
> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) => {
  const sizeClass =
    size === 'sm'
      ? 'px-3.5 py-2 text-xs min-h-[36px]'
      : size === 'lg'
      ? 'px-6 py-3 text-sm min-h-[46px]'
      : 'px-4 py-2.5 text-xs sm:text-sm min-h-[42px]';

  const variantClass =
    variant === 'primary'
      ? 'bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407] shadow-[0_8px_24px_rgba(124,198,238,0.28)] hover:opacity-95'
      : variant === 'danger'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200 hover:bg-rose-500/25'
      : variant === 'ghost'
      ? 'bg-transparent text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)] hover:bg-black/5 dark:hover:bg-white/10'
      : 'mv-liquid-surface mv-glass-thin text-[var(--mv-ink-primary)] hover:bg-white/80 dark:hover:bg-white/12';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc6ee] ${sizeClass} ${variantClass} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
};

export const GlassNavigation: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <GlassSurface
    tier="thin"
    interactive={false}
    className={`rounded-full px-2.5 py-1.5 ${className}`}
  >
    {children}
  </GlassSurface>
);

export function GlassTab<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  className = '',
}: {
  items: readonly { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`mv-liquid-surface mv-glass-thin inline-flex items-center gap-1 p-1 rounded-2xl ${className}`}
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
            className={`relative px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[36px] ${
              active
                ? 'text-[#030407] dark:text-[#030407]'
                : 'text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)]'
            }`}
          >
            {active && (
              <SpringAnimatedLens
                layoutId={layoutId}
                className="bg-[#7cc6ee] dark:bg-[#d6f1ff] shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono-tabular text-[11px] ${
                    active ? 'opacity-80' : 'text-[#2b7cb8] dark:text-[#7cc6ee]'
                  }`}
                >
                  {faCount(item.count)}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const GlassInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`w-full rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-white/[0.06] text-[var(--mv-ink-primary)] placeholder:text-[var(--mv-ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[#7cc6ee]/55 transition ${className}`}
  />
);

export const GlassModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidthClass = 'max-w-xl', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_OPTICAL }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'پنجره'}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={SPRING_SPATIAL}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass}`}
          >
            <GlassSurface tier="thick" holographic className="p-6 md:p-7 max-h-[88vh] overflow-y-auto mv-scroll-clean">
              {title && (
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={`بستن ${title}`}
                    className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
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
};

export const GlassDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'right' | 'bottom';
  widthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, side = 'right', widthClass = 'max-w-md', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex ${
            side === 'bottom' ? 'items-end justify-center' : 'justify-end'
          } bg-black/50 backdrop-blur-sm`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={side === 'bottom' ? { y: '100%' } : { x: '-100%' }}
            animate={side === 'bottom' ? { y: 0 } : { x: 0 }}
            exit={side === 'bottom' ? { y: '100%' } : { x: '-100%' }}
            transition={SPRING_SPATIAL}
            onClick={(e) => e.stopPropagation()}
            className={
              side === 'bottom'
                ? 'w-full max-w-2xl max-h-[84vh]'
                : `w-full ${widthClass} h-full`
            }
          >
            <GlassSurface
              tier="thick"
              className={`h-full flex flex-col ${
                side === 'bottom'
                  ? 'rounded-t-3xl rounded-b-none'
                  : 'rounded-s-3xl rounded-e-none'
              }`}
            >
              <div className="flex items-center justify-between px-6 py-4">
                <h2 className="text-base font-semibold tracking-tight">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={`بستن ${title}`}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 pb-6 mv-scroll-clean">{children}</div>
            </GlassSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const GlassMenu: React.FC<{
  open: boolean;
  onClose: () => void;
  align?: 'left' | 'right';
  children: React.ReactNode;
}> = ({ open, onClose, align = 'right', children }) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, scale: 0.92, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -4 }}
          transition={{ duration: 0.16, ease: EASE_OPTICAL }}
          className={`absolute z-40 mt-1.5 min-w-[210px] ${
            align === 'right' ? 'end-0' : 'start-0'
          }`}
        >
          <GlassSurface tier="thick" className="p-2 rounded-2xl shadow-2xl">
            {children}
          </GlassSurface>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const GlassTooltip: React.FC<{
  label: string;
  children: React.ReactNode;
}> = ({ label, children }) => {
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
            className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2.5 py-1 rounded-xl text-[11px] font-medium whitespace-nowrap mv-glass-thick text-[var(--mv-ink-primary)] z-50"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};
