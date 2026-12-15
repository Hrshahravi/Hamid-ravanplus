/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { faPct } from '../fa';
import { EASE_OPTICAL, SPRING_SPATIAL } from '../motion/motionEngine';
import { HolographicShaderStage } from './ds/HolographicShaderStage';

export const ArrivalPortal: React.FC<{
  onEnter: () => void;
  calmMode: boolean;
}> = ({ onEnter, calmMode }) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const duration = calmMode ? 900 : 2200;
    const id = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / duration) * 100));
      setProgress(pct);
      if (pct >= 100) window.clearInterval(id);
    }, 55);
    return () => window.clearInterval(id);
  }, [calmMode]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030407] text-[#f4f7fb] px-6 overflow-hidden"
      data-testid="arrival-portal"
    >
      <HolographicShaderStage
        theme="dark"
        calmMode={calmMode}
        intensity={1.15}
        className="absolute inset-0 w-full h-full opacity-90"
      />

      {/* Precision Optical Corner Reticles */}
      <div className="pointer-events-none fixed inset-6">
        <span className="absolute top-0 left-0 w-5 h-5 border-t border-l border-[#d6f1ff]/35" />
        <span className="absolute top-0 right-0 w-5 h-5 border-t border-r border-[#d6f1ff]/35" />
        <span className="absolute bottom-0 left-0 w-5 h-5 border-b border-l border-[#d6f1ff]/35" />
        <span className="absolute bottom-0 right-0 w-5 h-5 border-b border-r border-[#d6f1ff]/35" />
      </div>

      <motion.div
        initial={calmMode ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: calmMode ? 0.15 : 0.72, ease: EASE_OPTICAL }}
        className="relative z-10 flex flex-col items-center text-center max-w-xl space-y-8"
      >
        <div className="space-y-3">
          <p className="font-mono-tabular text-xs tracking-[0.32em] text-[#7cc6ee]">
            MINDVERSE
          </p>
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight leading-[1.35] text-[#f4f7fb]">
            جهانی تازه برای ارتباط انسانی و سلامت روان
          </h1>
          <p className="text-sm sm:text-base text-[#9aa6b8] leading-relaxed max-w-md mx-auto">
            پیش از ورود، یک نفس آرام بکشید. رایگان و در اولویت، با حریم خصوصی تفکیک‌شده و ساخته‌شده برای حضور آرام.
          </p>
        </div>

        {/* Holographic Breathing Horizon Ring */}
        <motion.div
          animate={
            calmMode
              ? undefined
              : {
                  scale: [0.97, 1.03, 0.97],
                }
          }
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-44 h-44 flex items-center justify-center"
        >
          <svg viewBox="0 0 180 180" className="w-full h-full" aria-hidden="true">
            <ellipse
              cx="90"
              cy="90"
              rx="78"
              ry="31"
              transform="rotate(-24 90 90)"
              stroke="#d6f1ff"
              strokeOpacity="0.52"
              strokeWidth="1.4"
              fill="none"
            />
            <ellipse
              cx="90"
              cy="90"
              rx="78"
              ry="31"
              transform="rotate(24 90 90)"
              stroke="#7cc6ee"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              fill="none"
            />
            <circle
              cx="90"
              cy="90"
              r="38"
              stroke="#b4b8ff"
              strokeOpacity="0.34"
              strokeWidth="1.1"
              fill="rgba(214,241,255,0.06)"
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <Sparkles className="w-5 h-5 text-[#d6f1ff] mb-1" aria-hidden="true" />
            <span className="font-mono-tabular text-xs text-[#d6f1ff]">{faPct(progress)}</span>
          </div>
        </motion.div>

        <div className="w-full max-w-xs space-y-3.5">
          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#7cc6ee] via-[#d6f1ff] to-[#6cc4a1] transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_SPATIAL}
            onClick={onEnter}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold bg-[#d6f1ff] text-[#030407] hover:bg-white shadow-[0_14px_38px_rgba(124,198,238,0.28)] transition cursor-pointer"
          >
            ورود به MINDVERSE
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};
