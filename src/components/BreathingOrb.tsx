import { Pause, Play, Wind } from 'lucide-react';
import { UI_STRINGS } from '../i18n/translations';
import { LocaleCode } from '../types/mindsync';
import { BreathingState } from '../utils/companionEngine';

interface BreathingOrbProps {
  lang: LocaleCode;
  accentHex: string;
  moodLabel: string;
  active: boolean;
  breathingState: BreathingState;
  onToggle: () => void;
}

export function BreathingOrb({
  lang,
  accentHex,
  moodLabel,
  active,
  breathingState,
  onToggle,
}: BreathingOrbProps) {
  const t = UI_STRINGS[lang].calmHub;
  const scale = !active
    ? 1
    : breathingState.phaseKey === 'Inhale'
      ? 1.12
      : breathingState.phaseKey === 'Hold'
        ? 1.14
        : 0.88;

  return (
    <div className="flex flex-col items-center justify-center gap-4 text-center">
      <div className="relative flex h-52 w-52 items-center justify-center sm:h-56 sm:w-56">
        {/* Soft volumetric outer halo */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full opacity-45 blur-2xl transition-transform duration-1000 ease-out"
          style={{
            background: `radial-gradient(circle, ${accentHex}66 0%, rgba(125,211,252,0.18) 55%, transparent 78%)`,
            transform: `scale(${scale * 1.08})`,
          }}
        />

        {/* Secondary Liquid Glass Aura Ring */}
        <div
          aria-hidden="true"
          className={`absolute inset-6 rounded-full border border-white/15 transition-transform duration-1000 ease-out ${
            active ? '' : 'animate-orb-idle'
          }`}
          style={{
            background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.22), ${accentHex}28 52%, rgba(9,13,22,0.5) 100%)`,
            boxShadow: `inset 0 1px 16px rgba(255,255,255,0.22), 0 0 42px ${accentHex}33`,
            transform: `scale(${scale})`,
          }}
        />

        {/* Inner Core Interactive Orb Button */}
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={active}
          aria-label={active ? t.pauseOrbAria : t.startOrbAria}
          data-testid="breathing-orb-button"
          className="liquid-pill group relative z-10 flex h-32 w-32 flex-col items-center justify-center gap-1.5 rounded-full text-slate-50 transition-all duration-300 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300"
        >
          {active ? (
            <Pause aria-hidden="true" className="h-5 w-5 text-sky-200" />
          ) : (
            <Play aria-hidden="true" className="h-5 w-5 text-sky-200" />
          )}
          <span className="font-display text-sm font-semibold tracking-tight">
            {active ? breathingState.phase : t.breatheIdleTitle}
          </span>
          <span className="font-mono text-[11px] text-slate-300 tabular-nums">
            {active ? `${breathingState.secondsRemaining}${t.secondsSuffix}` : moodLabel}
          </span>
        </button>
      </div>

      <div className="space-y-1">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-200">
          <Wind aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{active ? breathingState.guidance : t.tapOrbPrompt}</span>
        </p>
      </div>
    </div>
  );
}
