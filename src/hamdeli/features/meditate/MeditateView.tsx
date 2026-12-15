import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  LogOut,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { faClock, faCount, faNum, faPct } from '../../fa';
import { soundscapeEngine } from '../../audio/soundscapeEngine';
import { SafeMediaImage } from '../../components/ds/GlassPrimitives';
import { GlassDrawer } from '../../components/ds/LiquidGlass';
import { calculateBreathingPhase } from '../../domain/rules';
import { MEDITATION_WORLDS } from '../../domain/seedData';
import type { BreathingPatternId, MeditationWorldId, MindverseAppState } from '../../domain/types';
import { MeditationCanvas } from '../../worlds/MeditationCanvas';

function faPhase(phase: string): string {
  switch (phase) {
    case 'Inhale':
      return 'دم';
    case 'Exhale':
      return 'بازدم';
    case 'Hold':
      return 'نگه‌داشتن';
    default:
      return 'استراحت';
  }
}

export const MeditateView: React.FC<{
  state: MindverseAppState;
  initialWorldId?: MeditationWorldId;
  onLogSession: (worldId: MeditationWorldId, worldName: string, durationMinutes: number, pattern: string) => void;
  onActiveSessionChange?: (active: boolean) => void;
}> = ({ state, initialWorldId = 'aurora', onLogSession, onActiveSessionChange }) => {
  const [selectedWorldId, setSelectedWorldId] = useState<MeditationWorldId>(initialWorldId);
  const [pattern, setPattern] = useState<BreathingPatternId>('coherent_55');
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionPaused, setSessionPaused] = useState(false);
  const [audioActive, setAudioActive] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationMin, setDurationMin] = useState(5);
  const [render2DMode, setRender2DMode] = useState(
    state.calmMode || !state.featureFlags.threeDWorldsEnabled
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggedBanner, setLoggedBanner] = useState<string | null>(null);

  const world = MEDITATION_WORLDS.find((w) => w.id === selectedWorldId) ?? MEDITATION_WORLDS[0];
  const [mix, setMix] = useState(world.ambientPreset);

  useEffect(() => {
    setSelectedWorldId(initialWorldId);
  }, [initialWorldId]);

  useEffect(() => {
    onActiveSessionChange?.(sessionActive);
  }, [sessionActive, onActiveSessionChange]);

  useEffect(() => {
    setMix(world.ambientPreset);
    if (audioActive) {
      soundscapeEngine.updateMix(world.ambientPreset);
    }
  }, [world, audioActive]);

  useEffect(() => {
    if (!sessionActive || sessionPaused) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [sessionActive, sessionPaused]);

  useEffect(() => {
    return () => {
      soundscapeEngine.stop();
      onActiveSessionChange?.(false);
    };
  }, [onActiveSessionChange]);

  const breath = calculateBreathingPhase(elapsedSec, pattern);

  const handleToggleAudio = () => {
    if (audioActive) {
      soundscapeEngine.stop();
      setAudioActive(false);
    } else {
      soundscapeEngine.start(mix);
      setAudioActive(true);
    }
  };

  const handleStartSession = () => {
    setSessionActive(true);
    setSessionPaused(false);
    setLoggedBanner(null);
  };

  const handleExitAndLog = () => {
    const loggedMins = Math.max(1, Math.round(elapsedSec / 60) || 1);
    const patternLabel =
      pattern === 'box_4444'
        ? 'باکس ۴-۴-۴-۴'
        : pattern === 'calm_478'
        ? 'آرام ۴-۷-۸'
        : 'هماهنگ ۵٫۵ ثانیه';
    if (elapsedSec > 0) {
      onLogSession(world.id, world.name, loggedMins, patternLabel);
      soundscapeEngine.triggerBellChime();
      setLoggedBanner(
        `${faCount(loggedMins)} دقیقه در ${world.name} در خزانهٔ سلامت خصوصی ذخیره شد.`
      );
    }
    setSessionActive(false);
    setSessionPaused(false);
    setElapsedSec(0);
    soundscapeEngine.stop();
    setAudioActive(false);
  };

  return (
    <div
      className="relative rounded-[2rem] overflow-hidden bg-[#030407] text-[#f4f7fb] h-[calc(100vh-6.2rem)] min-h-[540px]"
      data-testid="meditate-fullscreen-stage"
    >
      {/* Full-Viewport 3D or Calm 2D Sanctuary */}
      <div className="absolute inset-0">
        {render2DMode ? (
          <div className="relative w-full h-full flex items-center justify-center">
            <SafeMediaImage
              src={world.previewImageUrl}
              alt={world.name}
              className="absolute inset-0 w-full h-full object-cover opacity-55"
              fallbackLabel={world.name}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030407] via-[#030407]/45 to-[#030407]/65" />
            <div
              className="relative z-10 w-48 h-48 rounded-full border-2 border-[#d6f1ff]/65 flex flex-col items-center justify-center transition-transform duration-700"
              style={{
                transform: `scale(${breath.ringScale})`,
                backgroundColor: 'rgba(10, 18, 34, 0.72)',
              }}
            >
              <span className="text-xl font-semibold text-[#f4f7fb]">{faPhase(breath.phase)}</span>
              <span className="font-mono-tabular text-xs text-[#7cc6ee]">
                {faNum(breath.secondsRemainingInPhase)} ثانیه
              </span>
            </div>
          </div>
        ) : (
          <MeditationCanvas
            world={world}
            breathScale={breath.ringScale}
            paused={sessionPaused}
          />
        )}
      </div>

      {/* Top Subtle Overlay (solid rgba, NO backdrop-filter over active WebGL canvas) */}
      <div className="relative z-10 p-4 sm:p-6 flex flex-wrap items-start justify-between gap-3 pointer-events-none">
        <div
          className="pointer-events-auto rounded-2xl px-4 py-2.5"
          style={{ backgroundColor: 'rgba(6, 11, 20, 0.78)' }}
        >
          <div className="text-xs font-semibold text-[#d6f1ff]">{world.name}</div>
          <div className="text-[11px] text-[#9aa6b8]">{world.subtitle}</div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div
            className="rounded-2xl px-4 py-2 text-start"
            style={{ backgroundColor: 'rgba(6, 11, 20, 0.78)' }}
          >
            <div className="text-xs font-medium text-[#7cc6ee]">
              {faPhase(breath.phase)} · {faNum(breath.secondsRemainingInPhase)} ثانیه
            </div>
            <div className="font-mono-tabular text-[11px] text-[#d6f1ff]">
              {faClock(Math.min(elapsedSec, durationMin * 60))} / {faNum(String(durationMin).padStart(2, '0'))}:۰۰
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="باز کردن کشوی صدای مراقبه و تنظیمات"
            className="min-h-[42px] px-3.5 rounded-2xl text-xs font-medium text-[#f4f7fb] inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: 'rgba(6, 11, 20, 0.84)' }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#7cc6ee]" />
            <span className="hidden sm:inline">صدا و آهنگ</span>
          </button>
        </div>
      </div>

      {loggedBanner && (
        <div className="relative z-10 px-4 sm:px-6">
          <div
            className="max-w-md rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
            style={{ backgroundColor: 'rgba(10, 28, 28, 0.90)' }}
          >
            <span className="inline-flex items-center gap-2 text-[#98e2c4]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{loggedBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setLoggedBanner(null)}
              className="underline text-[#d6f1ff] cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Bottom Floating Sanctuary Controls */}
      <div
        className={`hamdeli-meditate-controls ${
          sessionActive ? '' : 'hamdeli-picker-controls'
        } absolute bottom-5 inset-x-4 z-10 flex flex-col items-center gap-3 pointer-events-none`}
      >
        {sessionActive ? (
          /* ACTIVE MEDITATION HUD: Strictly Pause · Sound · Exit */
          <div
            className="pointer-events-auto rounded-full px-3 py-2 flex items-center gap-2 shadow-2xl"
            style={{ backgroundColor: 'rgba(6, 11, 20, 0.88)' }}
            data-testid="active-meditation-hud"
          >
            <button
              type="button"
              onClick={() => setSessionPaused((p) => !p)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#d6f1ff] text-[#030407] hover:bg-white transition cursor-pointer"
            >
              {sessionPaused ? <Play className="w-3.5 h-3.5 rtl:-scale-x-100" /> : <Pause className="w-3.5 h-3.5" />}
              {sessionPaused ? 'ادامه' : 'توقف'}
            </button>

            <button
              type="button"
              onClick={handleToggleAudio}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-[#f4f7fb] hover:bg-white/10 transition cursor-pointer"
            >
              {audioActive ? (
                <Volume2 className="w-3.5 h-3.5 text-[#6cc4a1]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>صدا</span>
            </button>

            <button
              type="button"
              onClick={handleExitAndLog}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-rose-200 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        ) : (
          /* SANCTUARY PICKER STATE */
          <>
            <div className="pointer-events-auto max-w-4xl w-full flex items-center gap-2 overflow-x-auto pb-1 mv-scroll-clean">
              {MEDITATION_WORLDS.map((w) => {
                const active = w.id === world.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWorldId(w.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                      active
                        ? 'bg-[#d6f1ff] text-[#030407]'
                        : 'text-[#d6f1ff] hover:bg-white/15'
                    }`}
                    style={
                      active ? undefined : { backgroundColor: 'rgba(6, 11, 20, 0.78)' }
                    }
                  >
                    {w.name}
                  </button>
                );
              })}
            </div>

            <div
              className="pointer-events-auto rounded-full px-3 py-2 flex items-center gap-2 shadow-2xl"
              style={{ backgroundColor: 'rgba(6, 11, 20, 0.88)' }}
            >
              <button
                type="button"
                onClick={handleStartSession}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-semibold bg-[#d6f1ff] text-[#030407] hover:bg-white transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 rtl:-scale-x-100" />
                شروع مراقبه
              </button>

              <button
                type="button"
                onClick={handleToggleAudio}
                aria-label="روشن یا خاموش کردن صدای محیط"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-[#f4f7fb] hover:bg-white/10 transition cursor-pointer"
              >
                {audioActive ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#6cc4a1]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>{audioActive ? 'صدا روشن' : 'صدا'}</span>
              </button>

              <button
                type="button"
                onClick={() => soundscapeEngine.triggerBellChime()}
                aria-label="زنگ کاسهٔ آوایی"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-medium text-[#f4f7fb] hover:bg-white/10 transition cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-[#e9b86b]" />
                <span className="hidden sm:inline">کاسه</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Expandable Soundscape, Cadence, Mode & Transcript Drawer */}
      <GlassDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="صدا و آهنگ تنفس پناهگاه"
      >
        <div className="space-y-6 text-sm">
          <div className="space-y-2">
            <label htmlFor="meditate-pattern-select" className="text-xs font-semibold text-[var(--mv-ink-secondary)]">
              ریتم تنفس
            </label>
            <select
              id="meditate-pattern-select"
              value={pattern}
              onChange={(e) => setPattern(e.target.value as BreathingPatternId)}
              className="w-full rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-[#0c1424]"
            >
              <option value="coherent_55">هماهنگ: دم ۵٫۵ ثانیه / بازدم ۵٫۵ ثانیه</option>
              <option value="box_4444">باکس ۴-۴-۴-۴ برای زمین‌گیری</option>
              <option value="calm_478">آرام ۴-۷-۸ برای خواب</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="meditate-duration-select" className="text-xs font-semibold text-[var(--mv-ink-secondary)]">
              مدت هدف
            </label>
            <select
              id="meditate-duration-select"
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-full rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-[#0c1424]"
            >
              <option value={3}>۳ دقیقه</option>
              <option value={5}>۵ دقیقه</option>
              <option value={10}>۱۰ دقیقه</option>
              <option value={15}>۱۵ دقیقه</option>
            </select>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-xs font-medium">حالت نمایش</span>
            <button
              type="button"
              onClick={() => setRender2DMode((v) => !v)}
              className="px-3.5 py-2 rounded-2xl text-xs font-medium bg-[#7cc6ee]/20 text-[#1a5b92] dark:text-[#d6f1ff] cursor-pointer"
            >
              {render2DMode ? 'رفتن به صحنهٔ سه‌بعدی' : 'استفاده از نمای دوبعدی آرام'}
            </button>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[var(--mv-ink-secondary)]">
              ترکیب صدای محیط
            </div>
            {(
              [
                ['rain', 'باران آرام'],
                ['ocean', 'موج اقیانوس'],
                ['wind', 'باد سدر'],
                ['bowl', 'کاسهٔ هارمونیک'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{label}</span>
                  <span className="font-mono-tabular text-[var(--mv-ink-secondary)]">
                    {faPct(mix[key] * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mix[key]}
                  aria-label={label}
                  onChange={(e) => {
                    const next = { ...mix, [key]: Number(e.target.value) };
                    setMix(next);
                    if (audioActive) soundscapeEngine.updateMix(next);
                  }}
                  className="w-full accent-[#7cc6ee]"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--mv-ink-secondary)]">
              متن همراه دسترس‌پذیر
            </div>
            <ol className="space-y-2 text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
              {world.transcript.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono-tabular text-[#7cc6ee]">{faNum(`0${i + 1}.`)}</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </GlassDrawer>
    </div>
  );
};
