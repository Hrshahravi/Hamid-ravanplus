import { useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, Move, Settings, Volume2, VolumeX, X } from 'lucide-react';
import type { LocaleCode } from '../../types/mindsync';
import { ROOMS } from './roomsData';
import type { ClinicPlayer, Handedness } from './clinicPlayer';
import type { ClinicAudio } from './clinicAudio';
import type { PlayerStatus } from './PlayerRig';
import type { StickVisual } from './useClinicInput';

function roomLabel(lang: LocaleCode, roomId: string): string {
  const room = ROOMS.find((entry) => entry.id === roomId);
  if (!room) return roomId;
  return lang === 'fa' ? room.nameFa : room.nameEn;
}

function placeLabel(lang: LocaleCode, status: PlayerStatus): string {
  if (status.roomId) {
    const room = ROOMS.find((entry) => entry.id === status.roomId);
    if (room) return lang === 'fa' ? room.nameFa : room.nameEn;
  }
  if (status.zone === 'lobby') return lang === 'fa' ? 'لابی · پذیرش' : 'Lobby · Reception';
  return lang === 'fa' ? 'راهروی کلینیک' : 'Clinic corridor';
}

const STICK_SIZE = 'clamp(128px, 32vmin, 164px)';

export function ClinicHud({
  lang,
  player,
  audio,
  status,
  isTouch,
  pointerLocked,
  controlsOpen,
  onControlsOpen,
  onStartConversation,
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
  onStartConversation?: (roomId: string) => void;
  stickVisual: { current: StickVisual };
}) {
  const fa = lang === 'fa';
  const [soundOn, setSoundOn] = useState(true);
  const [speed, setSpeed] = useState(player.speed);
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
  const changeHand = (next: Handedness) => {
    setHand(next);
    player.setHand(next);
  };

  const near = status.nearDoor;
  const nearOpen = near ? near.open || near.target === 1 : false;
  const doorPrompt = near
    ? nearOpen
      ? fa
        ? `بستن در — ${roomLabel(lang, near.roomId)}`
        : `Close door — ${roomLabel(lang, near.roomId)}`
      : fa
        ? `باز کردن در — ${roomLabel(lang, near.roomId)}`
        : `Open door — ${roomLabel(lang, near.roomId)}`
    : '';

  const seated = status.seatPhase === 'seated' || status.seatPhase === 'sitting';
  const nearSeatRoom = status.nearSeatRoomId;
  const showSeatPrompt = seated || (status.seatPhase === 'standing' && Boolean(nearSeatRoom));
  const seatRoomId = seated ? status.seatedRoomId : nearSeatRoom;
  const promptStyle: CSSProperties = {
    bottom: isTouch
      ? `calc(${STICK_SIZE} + 1.35rem + env(safe-area-inset-bottom, 0px))`
      : '1rem',
  };

  const joystickStyle: CSSProperties = {
    position: 'absolute',
    bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
    ...(hand === 'left'
      ? { left: 'calc(0.75rem + env(safe-area-inset-left, 0px))' }
      : { right: 'calc(0.75rem + env(safe-area-inset-right, 0px))' }),
    width: STICK_SIZE,
    height: STICK_SIZE,
    zIndex: 25,
    touchAction: 'none',
  };

  return (
    <>
      <style>{`
        .clinic-stick-active {
          border-color: rgba(186, 230, 253, 0.72) !important;
          background-color: rgba(7, 16, 15, 0.56) !important;
        }
      `}</style>

      {/* Place name, quiet and readable over the scene. */}
      <p
        data-testid="clinic-place"
        aria-live="polite"
        className="pointer-events-none absolute start-3 top-3 z-10 w-fit max-w-[58%] truncate rounded-xl border border-white/15 bg-[#07100f]/85 px-3 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-xl"
      >
        {placeLabel(lang, status)}
      </p>

      {/* Desktop control hint. */}
      {!isTouch && (
        <p className="pointer-events-none absolute start-3 top-12 z-10 hidden max-w-[70%] rounded-lg border border-white/10 bg-[#07100f]/70 px-2.5 py-1 text-xs text-slate-200 backdrop-blur-xl min-[420px]:block">
          {pointerLocked
            ? fa
              ? 'ماوس گرفته شد · Esc آزاد می‌کند'
              : 'Mouse captured · Esc releases'
            : fa
              ? 'WASD راه‌رفتن · کلیک برای گرفتن ماوس · E برای در'
              : 'WASD walks · click to capture mouse · E opens a door'}
        </p>
      )}

      {/* Persistent left/right joystick-position selector for touch screens. */}
      {isTouch && (
        <div
          data-clinic-ui
          role="group"
          aria-label={fa ? 'سمت جویی‌استیک حرکت' : 'Movement joystick side'}
          className="pointer-events-auto absolute start-3 top-[3.15rem] z-30 flex items-center gap-1 rounded-2xl border border-white/15 bg-[#07100f]/85 p-1 text-slate-100 shadow-lg backdrop-blur-xl"
        >
          <Move aria-hidden="true" className="ms-1 h-4 w-4 text-slate-300" />
          {(['left', 'right'] as const).map((side) => {
            const active = hand === side;
            return (
              <button
                key={side}
                type="button"
                onClick={() => changeHand(side)}
                aria-pressed={active}
                aria-label={
                  side === 'left'
                    ? fa
                      ? 'جویی‌استیک حرکت در سمت چپ'
                      : 'Movement joystick on the left'
                    : fa
                      ? 'جویی‌استیک حرکت در سمت راست'
                      : 'Movement joystick on the right'
                }
                data-testid={`clinic-hand-${side}`}
                className={`inline-flex min-h-[44px] min-w-[58px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-medium ${
                  active
                    ? 'border-sky-200/70 bg-sky-200/20 text-slate-50'
                    : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                }`}
              >
                {side === 'left' ? (
                  <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {side === 'left' ? (fa ? 'چپ' : 'Left') : fa ? 'راست' : 'Right'}
              </button>
            );
          })}
        </div>
      )}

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
            top: isTouch ? '7.1rem' : '4.5rem',
            insetInlineEnd: '0.75rem',
            zIndex: 60,
            width: 'min(20rem, calc(100% - 1.5rem))',
            maxHeight: isTouch ? 'calc(100% - 7.6rem)' : 'calc(100% - 5rem)',
            overflowY: 'auto',
            touchAction: 'pan-y',
          }}
          className="pointer-events-auto space-y-2 overscroll-contain rounded-2xl border border-white/15 bg-[#07100f]/95 p-3 text-slate-100 shadow-2xl backdrop-blur-xl"
        >
          <p className="text-sm font-semibold text-slate-50">{fa ? 'کنترل‌های کلینیک' : 'Clinic controls'}</p>
          {isTouch ? (
            <p className="text-xs leading-relaxed text-slate-200">
              {fa
                ? 'جویی‌استیک حرکت در سمت انتخاب‌شده است؛ هر جای دیگر صحنه را بکشید تا نگاه کنید. با دکمه‌های چپ/راست بالا سمت آن را عوض کنید.'
                : 'The movement joystick sits on the side you chose; drag anywhere else on the scene to look. Use the Left/Right selector above to move it.'}
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-slate-200">
              {fa
                ? 'با WASD یا کلیدهای جهت راه بروید. با ماوس یا کشیدن نگاه کنید. E یا Enter در نزدیک را باز می‌کند و Esc ماوس را آزاد می‌کند.'
                : 'WASD/arrows walk. Mouse or drag looks. E or Enter opens a nearby door; Esc releases the mouse.'}
            </p>
          )}

          <label className="block space-y-1 text-xs text-slate-200" htmlFor="clinic-walk-speed">
            <span className="flex justify-between">
              <span>{fa ? 'سرعت راه‌رفتن' : 'Walking speed'}</span>
              <span dir="ltr" className="tabular-nums text-slate-100">{speed.toFixed(1)} m/s</span>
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
        </div>
      )}

      {/* The anchored movement joystick: one corner, equivalent on either side. */}
      {isTouch && status.seatPhase === 'standing' && (
        <div
          ref={(node) => {
            stickVisual.current.zone = node;
            stickVisual.current.base = node;
          }}
          data-testid="clinic-joystick"
          data-side={hand}
          aria-hidden="true"
          style={joystickStyle}
          className="pointer-events-auto touch-none select-none rounded-full border border-white/25 bg-[#07100f]/35 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] backdrop-blur-[3px]"
        >
          <div className="pointer-events-none absolute inset-[17%] rounded-full border border-white/12" />
          <div className="pointer-events-none absolute inset-[33%] rounded-full border border-white/10" />
          <div
            ref={(node) => {
              stickVisual.current.knob = node;
            }}
            data-testid="clinic-joystick-knob"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[42%] w-[42%] rounded-full border border-white/60 bg-sky-100/65 shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
            style={{ transform: 'translate(-50%, -50%)' }}
          />
        </div>
      )}

      {!isTouch && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
            pointerLocked ? 'bg-sky-100/80' : 'bg-white/45'
          }`}
        />
      )}

      {/* Contextual interactions: the visitor chair first, then a nearby door. */}
      {(showSeatPrompt || near) && (
        <div
          className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-3"
          style={promptStyle}
        >
          {showSeatPrompt && seatRoomId && (
            <div
              data-testid="visitor-seat-prompt"
              data-clinic-ui
              className="pointer-events-auto flex max-w-[calc(100%_-_1rem)] flex-col items-center gap-2 rounded-2xl border border-sky-200/45 bg-[#07100f]/92 p-2.5 text-slate-50 shadow-xl backdrop-blur-xl"
            >
              <p className="px-1 text-center text-xs text-slate-100">
                {seated
                  ? fa
                    ? `روی صندلی مراجع — ${roomLabel(lang, seatRoomId)}`
                    : `Seated in the visitor chair — ${roomLabel(lang, seatRoomId)}`
                  : fa
                    ? `صندلی مراجع — ${roomLabel(lang, seatRoomId)}`
                    : `Visitor chair — ${roomLabel(lang, seatRoomId)}`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {seated ? (
                  <button
                    type="button"
                    data-testid="visitor-stand"
                    onClick={() => {
                      void audio.start();
                      player.stand();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-white/[0.06] px-4 text-sm font-medium text-slate-50 hover:bg-white/10"
                  >
                    {fa ? 'ایستادن' : 'Stand up'}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="visitor-sit"
                    onClick={() => {
                      void audio.start();
                      player.sit();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-sky-200/60 bg-sky-200/20 px-4 text-sm font-semibold text-slate-50 hover:bg-sky-200/30"
                  >
                    {fa ? 'نشستن' : 'Sit down'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="visitor-talk"
                  onClick={() => {
                    void audio.start();
                    onStartConversation?.(seatRoomId);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-sky-200 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-100"
                >
                  {fa ? 'شروع گفت‌وگو' : 'Start conversation'}
                </button>
              </div>
            </div>
          )}

          {near && (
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
              {doorPrompt}
            </button>
          )}
        </div>
      )}
    </>
  );
}
