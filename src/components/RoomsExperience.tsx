import { Component, lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * A crash inside the 3D scene must never blank the whole clinic: the boundary
 * keeps the page alive and the room list below stays usable.
 */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
import { MessageCircleHeart } from 'lucide-react';
import { LocaleCode } from '../types/mindsync';
import { ROOMS } from '../three/rooms/roomsData';
import {
  consultantForRoom,
  consultantName,
  consultantSpecialty,
  consultantStarters,
} from '../data/consultants';
import { detectQualityProfile, isWebGLAvailable, QualityProfile } from '../three/quality';

const RoomsScene = lazy(() => import('../three/rooms/RoomsScene'));

/**
 * The eight rooms of RavanPlus. The 3D clinic is an enhancement: every room is
 * also a real button below it, so entry and exit work on every device, with a
 * keyboard, a screen reader, and without WebGL.
 */
export function RoomsExperience({
  lang,
  onOpenChat,
}: {
  lang: LocaleCode;
  /**
   * Open the companion inside this room, with an optional starter message.
   *
   * Without it a room is only a description: the visitor enters, reads who the
   * consultant is, and finds no way to talk. That was the navigation failure.
   */
  onOpenChat?: (roomId: string, starter?: string) => void;
}) {
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [physicalRoomId, setPhysicalRoomId] = useState<string | null>(null);

  useEffect(() => {
    setProfile(isWebGLAvailable() ? detectQualityProfile() : 'accessible');
  }, []);

  const activeRoom = activeRoomId
    ? ROOMS.find((room) => room.id === activeRoomId) ?? null
    : null;
  const handleRoomChange = useCallback((roomId: string | null) => {
    setPhysicalRoomId(roomId);
    setActiveRoomId(roomId);
  }, []);
  const handleQualityChange = useCallback((next: QualityProfile) => setProfile(next), []);
  // The chosen room decides which consultant configuration is active.
  const activeConsultant = activeRoom ? consultantForRoom(activeRoom.id) : null;
  const enterLabel = lang === 'fa' ? 'ورود' : 'Enter';
  const backLabel = lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the corridor';
  const walkMode = profile !== 'accessible';
  const insideActiveRoom = walkMode && physicalRoomId !== null && physicalRoomId === activeRoomId;

  return (
    <section aria-labelledby="rooms-title" className="space-y-5" data-testid="rooms-experience">
      <div className="space-y-1">
        <h2 id="rooms-title" className="display-hero text-slate-50">
          {lang === 'fa' ? 'اتاق‌های روان‌پلاس' : 'The rooms of RavanPlus'}
        </h2>
        <p className="text-sm text-[var(--text-muted-warm)]">
          {lang === 'fa'
            ? 'از پذیرش وارد شوید، در راهرو قدم بزنید و هر اتاق را از درِ خودش باز کنید. روی گوشی سمت جویی‌استیک را انتخاب کنید، با آن راه بروید و بقیه صحنه را برای نگاه بکشید؛ روی رایانه با WASD و ماوس.'
            : 'Enter at reception, walk the corridor and open each room through its own door. On a phone choose the joystick side, walk with it and drag the rest of the scene to look; on a computer use WASD and the mouse.'}
        </p>
      </div>

      {profile !== 'accessible' && (
        <SceneBoundary
          fallback={
            <p
              role="alert"
              data-testid="rooms-3d-fallback"
              className="rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 text-xs leading-relaxed text-amber-100"
            >
              {lang === 'fa'
                ? 'نمای سه‌بعدی روی این دستگاه باز نشد. هشت اتاق از فهرست زیر قابل انتخاب و استفاده هستند.'
                : 'The 3D view could not start on this device. All eight rooms stay usable in the list below.'}
            </p>
          }
        >
          <Suspense
          fallback={
            <div className="spatial-glass flex h-[380px] items-center justify-center rounded-[28px] text-sm text-slate-300">
              {lang === 'fa' ? 'در حال آماده‌سازی اتاق‌ها…' : 'Preparing the rooms…'}
            </div>
          }
        >
          <RoomsScene
            lang={lang}
            profile={profile as Exclude<QualityProfile, 'accessible'>}
            onRoomChange={handleRoomChange}
            onQualityChange={handleQualityChange}
            onOpenChat={onOpenChat}
          />
          </Suspense>
        </SceneBoundary>
      )}

      {activeRoom && activeConsultant && (
        <div
          className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.04] p-4"
          data-testid="rooms-active"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <p className="flex flex-wrap items-center gap-2 font-display text-sm font-semibold text-slate-50">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: activeRoom.accentHex }}
                />
                <span>{consultantName(activeConsultant, lang)}</span>
                <span className="rounded-full border border-white/20 px-2 py-0.5 text-xs font-normal text-[var(--text-muted-warm)]">
                  {consultantSpecialty(activeConsultant, lang)}
                </span>
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]">
                {lang === 'fa' ? activeConsultant.styleFa : activeConsultant.styleEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveRoomId(null);
              }}
              data-testid="rooms-back"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10"
            >
              {walkMode ? (lang === 'fa' ? 'بستن جزئیات' : 'Hide details') : backLabel}
            </button>
          </div>

          {walkMode && (
            <p
              data-testid="rooms-walk-hint"
              className="rounded-xl border border-sky-200/25 bg-sky-200/10 p-3 text-xs leading-relaxed text-slate-100"
            >
              {insideActiveRoom
                ? lang === 'fa'
                  ? 'شما در این اتاق هستید. برای بازگشت به راهرو از درِ همین اتاق بیرون بروید.'
                  : 'You are in this room. Leave through its door to return to the corridor.'
                : lang === 'fa'
                  ? 'این اطلاعات اتاق است. برای ورود، در راهرو به سمت درِ این اتاق بروید و آن را باز کنید.'
                  : 'Room information. To go inside, walk down the corridor to this room’s door and open it.'}
            </p>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-200">
              {lang === 'fa' ? 'شروع گفت‌وگو' : 'Conversation starters'}
            </p>
            <ul className="flex flex-wrap gap-2" data-testid="room-starters">
              {consultantStarters(activeConsultant, lang).map((starter) => (
                <li key={starter}>
                  <button
                    type="button"
                    onClick={() => onOpenChat?.(activeRoom.id, starter)}
                    className="min-h-[36px] rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
                  >
                    {starter}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/*
            The way into the conversation, from inside the room.

            It was missing: a visitor entered a room, saw who the consultant is,
            and had no control that opened the chat. This button carries the
            room's own id to the companion.
          */}
          <button
            type="button"
            onClick={() => onOpenChat?.(activeRoom.id)}
            data-testid="room-open-chat"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-200 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-100"
          >
            <MessageCircleHeart aria-hidden="true" className="h-4 w-4" />
            {lang === 'fa'
              ? `گفت‌وگو با همراه هوش مصنوعی در اتاق ${activeRoom.nameFa}`
              : `Talk with the AI companion in ${activeRoom.nameEn}`}
          </button>

          <p
            role="note"
            data-testid="consultant-disclosure"
            className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-relaxed text-amber-100"
          >
            {lang === 'fa'
              ? 'این همراه یک سیستم هوش مصنوعی است، نه روان‌شناس یا روان‌پزشک دارای مجوز. تشخیص نمی‌دهد و دارو تجویز نمی‌کند. پاسخ‌ها از مدل زبانی روی سرویس امن کلینیک می‌آید و با برچسب «پاسخ از مدل» نشان داده می‌شود؛ اگر سرویس در دسترس نباشد، خطا نشان داده می‌شود و پاسخی ساخته نمی‌شود.'
              : 'This companion is an AI system, not a licensed psychologist or psychiatrist. It does not diagnose or prescribe. Answers come from a language model on the clinic’s secure service and are labelled “model answer”; if the service is unavailable an error is shown and no answer is invented.'}
          </p>
        </div>
      )}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="rooms-list">
        {ROOMS.map((room) => {
          const active = room.id === activeRoomId;
          return (
            <li key={room.id}>
              <button
                type="button"
                onClick={() => setActiveRoomId(room.id)}
                aria-pressed={active}
                data-testid={`room-${room.id}`}
                className={`flex min-h-[44px] w-full flex-col items-start gap-1 rounded-2xl border p-4 text-start transition-colors ${
                  active
                    ? 'border-white/40 bg-white/10'
                    : 'spatial-glass border-white/10 hover:bg-white/10'
                }`}
              >
                <span className="font-display text-sm font-semibold text-slate-50">
                  {lang === 'fa' ? room.nameFa : room.nameEn}
                </span>
                <span className="text-xs leading-relaxed text-[var(--text-muted-warm)]">
                  {lang === 'fa' ? room.purposeFa : room.purposeEn}
                </span>
                <span className="text-xs font-medium" style={{ color: room.accentHex }}>
                  {walkMode
                    ? active
                      ? lang === 'fa'
                        ? 'بستن جزئیات'
                        : 'Hide details'
                      : lang === 'fa'
                        ? 'اطلاعات اتاق'
                        : 'Room details'
                    : active
                      ? backLabel
                      : enterLabel}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]/80">
        {lang === 'fa'
          ? 'این اتاق‌ها محیط‌های آرامش و آموزش‌اند، نه خدمات اورژانس. برای تشخیص یا درمان با متخصص دارای مجوز تماس بگیرید.'
          : 'These rooms are calm and learning spaces, not emergency care. For assessment or treatment, reach a licensed professional.'}
      </p>
    </section>
  );
}
