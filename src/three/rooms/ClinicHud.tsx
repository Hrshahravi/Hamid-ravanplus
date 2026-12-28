import { useState, type CSSProperties } from 'react';
import { Move, MousePointer2, Settings, Volume2, VolumeX, X } from 'lucide-react';
import type { LocaleCode } from '../../types/mindsync';
import { ROOMS } from './roomsData';
import type { ClinicPlayer, ControlLayout, Handedness } from './clinicPlayer';
import type { ClinicAudio } from './clinicAudio';
import type { PlayerStatus } from './PlayerRig';
import type { StickVisual } from './useClinicInput';

function placeLabel(lang: LocaleCode, status: PlayerStatus): string {
  if (status.roomId) {
    const room = ROOMS.find((entry) => entry.id === status.roomId);
    if (room) return lang === 'fa' ? room.nameFa : room.nameEn;
  }
  if (status.zone === 'lobby') return lang === 'fa' ? 'لابی · پذیرش' : 'Lobby · Reception';
  return lang === 'fa' ? 'راهروی کلینیک' : 'Clinic corridor';
}

function doorLabel(lang: LocaleCode, roomId: string): string {
  const room = ROOMS.find((entry) => entry.id === roomId);
  if (!room) return roomId;
  return lang === 'fa' ? room.nameFa : room.nameEn;
}

export function ClinicHud({
  lang,
  player,
  audio,
  status,
  isTouch,
  pointerLocked,
  controlsOpen,
  onControlsOpen,
  onCaptureMouse,
  stickVisual,
}: {
  lang: LocaleCode;
  player: ClinicPlayer;
  audio: ClinicAudio;
  status: PlayerStatus;
  isTouch: boolean;
  pointerLocked: boolean;
  controlsOpen: boolean;
  onControlsOpen: (open: boolean) => void;
  onCaptureMouse: () => void;
  stickVisual: { current: StickVisual };
}) {
  const fa = lang === 'fa';
  const [soundOn, setSoundOn] = useState(true);
  const [speed, setSpeed] = useState(player.speed);
  const [layout, setLayout] = useState<ControlLayout>(player.layout);
  const [hand, setHand] = useState<Handedness>(player.hand);

  const changeSound = (next: boolean) => {
    setSoundOn(next);
    audio.setEnabled(next);
    if (next) void audio.start();
  };
  const changeSpeed = (next: number) => {
    setSpeed(next);
    player.setSpeed(next);
  };
  const changeLayout = (next: ControlLayout) => {
    setLayout(next);
    player.setLayout(next);
  };
  const changeHand = (next: Handedness) => {
    setHand(next);
    player.setHand(next);
  };

  const near = status.nearDoor;
  const nearOpen = near ? near.open || near.target === 1 : false;
  const prompt = near
    ? nearOpen
      ? fa
        ? `بستن در — ${doorLabel(lang, near.roomId)}`
        : `Close door — ${doorLabel(lang, near.roomId)}`
      : fa
        ? `باز کردن در — ${doorLabel(lang, near.roomId)}`
        : `Open door — ${doorLabel(lang, near.roomId)}`
    : '';

  const padHintStyle: CSSProperties = (() => {
    if (!isTouch) return {};
    if (layout === 'one') {
      return { left: '50%', bottom: '10px', transform: 'translateX(-50%)' };
    }
    if (hand === 'left') return { left: '58px', bottom: '50px' };
    return { right: '58px', bottom: '50px' };
  })();

  return (
    <>
      {/* Place name, quiet and readable over the scene. */}
      <p
        data-testid="clinic-place"
        aria-live="polite"
        className="pointer-events-none absolute start-3 top-3 z-10 w-fit max-w-[62%] truncate rounded-xl border border-white/15 bg-[#07100f]/85 px-3 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-xl"
      >
        {placeLabel(lang, status)}
      </p>

      {/* Interaction hint: the location pill used to be the only overlay. */}
      <p className="pointer-events-none absolute start-3 top-12 z-10 hidden max-w-[70%] rounded-lg border border-white/10 bg-[#07100f]/70 px-2.5 py-1 text-xs text-slate-200 backdrop-blur-xl min-[420px]:block">
        {isTouch
          ? layout === 'one'
            ? fa
              ? 'انگشت پایین: راه‌رفتن · انگشت بالا: نگاه'
              : 'Lower thumb walks · upper drag looks'
            : fa
              ? 'سمت دست: راه‌رفتن · سمت دیگر: نگاه'
              : 'Hand side walks · other side looks'
          : pointerLocked
            ? fa
              ? 'ماوس گرفته شد · Esc آزاد می‌کند'
              : 'Mouse captured · Esc releases'
            : fa
              ? 'WASD راه‌رفتن · کلیک برای گرفتن ماوس · E برای در'
              : 'WASD walks · click to capture mouse · E opens a door'}
      </p>

      <div
        className="pointer-events-none absolute flex items-center gap-2"
        style={{ top: '0.75rem', insetInlineEnd: '0.75rem', zIndex: 40 }}
        data-clinic-ui
      >
        <button
          type="button"
          onClick={() => changeSound(!soundOn)}
          aria-label={soundOn ? (fa ? 'قطع صدا' : 'Mute clinic sound') : fa ? 'روشن کردن صدا' : 'Unmute clinic sound'}
          aria-pressed={soundOn}
          data-testid="clinic-sound-toggle"
          className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-[#07100f]/85 text-slate-100 backdrop-blur-xl hover:bg-white/10"
        >
          {soundOn ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => onControlsOpen(!controlsOpen)}
          aria-label={fa ? 'کنترل‌ها' : 'Controls'}
          aria-expanded={controlsOpen}
          data-testid="clinic-controls-toggle"
          className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-[#07100f]/85 text-slate-100 backdrop-blur-xl hover:bg-white/10"
        >
          {controlsOpen ? <X aria-hidden="true" className="h-4 w-4" /> : <Settings aria-hidden="true" className="h-4 w-4" />}
        </button>
      </div>

      {controlsOpen && (
        <div
          data-clinic-ui
          style={{
            position: 'absolute',
            top: '4.5rem',
            insetInlineEnd: '0.75rem',
            zIndex: 60,
            width: 'min(20rem, calc(100% - 1.5rem))',
            maxHeight: 'calc(100% - 5.5rem)',
            overflowY: 'auto',
            touchAction: 'pan-y',
          }}
          className="pointer-events-auto space-y-3 overscroll-contain rounded-2xl border border-white/15 bg-[#07100f]/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
        >
          <p className="text-sm font-semibold text-slate-50">{fa ? 'کنترل‌های کلینیک' : 'Clinic controls'}</p>
          {isTouch ? (
            <p className="text-xs leading-relaxed text-slate-200">
              {layout === 'one'
                ? fa
                  ? 'یک‌انگشتی: پایین صفحه را بکشید تا راه بروید، بالا را برای نگاه. روی در یا دکمه باز کردن بزنید.'
                  : 'One-thumb: drag the lower part to walk and the upper part to look. Tap a door or the prompt to open it.'
                : fa
                  ? 'دو انگشتی: ناحیه دست شما راه‌رفتن و ناحیه دیگر نگاه است. روی در یا دکمه باز کردن بزنید.'
                  : 'Two-thumb: your hand side walks and the other side looks. Tap a door or the prompt to open it.'}
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-slate-200">
              {fa
                ? 'با WASD یا کلیدهای جهت راه بروید. با ماوس یا کشیدن نگاه کنید. E یا Enter در نزدیک را باز می‌کند و Esc ماوس را آزاد می‌کند.'
                : 'Walk with WASD or the arrow keys. Look with the mouse or drag. E or Enter opens a nearby door; Esc releases the mouse.'}
            </p>
          )}

          <label className="block space-y-1 text-xs text-slate-200" htmlFor="clinic-walk-speed">
            <span className="flex justify-between">
              <span>{fa ? 'سرعت راه‌رفتن' : 'Walking speed'}</span>
              <span className="tabular-nums text-slate-100">{speed.toFixed(1)} m/s</span>
            </span>
            <input
              id="clinic-walk-speed"
              type="range"
              min={1.25}
              max={3.4}
              step={0.05}
              value={speed}
              aria-label={fa ? 'سرعت راه‌رفتن' : 'Walking speed'}
              onChange={(event) => changeSpeed(Number(event.target.value))}
              className="w-full accent-sky-200"
            />
          </label>

          <div className="space-y-1.5">
            <p className="text-xs text-slate-200">{fa ? 'چیدمان لمسی' : 'Touch layout'}</p>
            <div className="flex gap-2">
              {(['two', 'one'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => changeLayout(mode)}
                  aria-pressed={layout === mode}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium ${
                    layout === mode
                      ? 'border-sky-200/70 bg-sky-200/15 text-slate-50'
                      : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {mode === 'two' ? (
                    fa ? 'دو انگشتی' : 'Two-thumb'
                  ) : (
                    <>
                      <Move aria-hidden="true" className="h-3.5 w-3.5" />
                      {fa ? 'یک‌انگشتی' : 'One-thumb'}
                    </>
                  )}
                </button>
              ))}
            </div>
            {layout === 'two' && (
              <div className="flex gap-2">
                {(['left', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => changeHand(side)}
                    aria-pressed={hand === side}
                    className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border px-2 text-xs font-medium ${
                      hand === side
                        ? 'border-sky-200/70 bg-sky-200/15 text-slate-50'
                        : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {side === 'left' ? (fa ? 'دست چپ' : 'Left hand') : fa ? 'دست راست' : 'Right hand'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!isTouch && (
            <button
              type="button"
              onClick={onCaptureMouse}
              data-testid="clinic-capture-mouse"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-slate-100 hover:bg-white/10"
            >
              <MousePointer2 aria-hidden="true" className="h-4 w-4" />
              {pointerLocked
                ? fa
                  ? 'ماوس گرفته شد — Esc برای آزادسازی'
                  : 'Mouse captured — Esc releases'
                : fa
                  ? 'گرفتن ماوس برای چرخش نگاه'
                  : 'Capture mouse for mouse-look'}
            </button>
          )}
        </div>
      )}

      {/* A translucent resting pad on touch screens shows where to walk. */}
      {isTouch && (
        <div
          aria-hidden="true"
          style={padHintStyle}
          className="pointer-events-none absolute z-10 flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-[#07100f]/25 text-[11px] font-medium tracking-wide text-slate-100/80 backdrop-blur-[2px]"
        >
          {fa ? 'راه‌رفتن' : 'WALK'}
        </div>
      )}

      {/* Floating joystick spawned at the touch point. */}
      <div
        ref={(node) => {
          stickVisual.current.base = node;
        }}
        style={{ display: 'none' }}
        className="pointer-events-none absolute z-20 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30 bg-[#07100f]/45 backdrop-blur-sm"
      >
        <div
          ref={(node) => {
            stickVisual.current.knob = node;
          }}
          className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full border border-white/50 bg-sky-100/60 shadow-lg"
        />
      </div>

      {!isTouch && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
            pointerLocked ? 'bg-sky-100/80' : 'bg-white/45'
          }`}
        />
      )}

      {/* Contextual door interaction. */}
      {near && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-3">
          <button
            type="button"
            data-testid="clinic-door-prompt"
            data-clinic-ui
            onClick={() => {
              void audio.start();
              player.interact();
            }}
            className="pointer-events-auto inline-flex min-h-[44px] max-w-[calc(100%_-_1rem)] items-center justify-center rounded-2xl border border-sky-200/50 bg-[#07100f]/90 px-4 text-sm font-medium text-slate-50 shadow-xl backdrop-blur-xl hover:bg-white/10"
          >
            {prompt}
          </button>
        </div>
      )}
    </>
  );
}
