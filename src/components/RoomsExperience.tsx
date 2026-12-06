import { lazy, Suspense, useEffect, useState } from 'react';
import { LocaleCode } from '../types/mindsync';
import { ROOMS } from '../three/rooms/roomsData';
import { detectQualityProfile, isWebGLAvailable, QualityProfile } from '../three/quality';

const RoomsScene = lazy(() => import('../three/rooms/RoomsScene'));

/**
 * The eight rooms of RavanPlus. The 3D atrium is an enhancement: every room is
 * also a real button below it, so entry and exit work on every device, with a
 * keyboard, a screen reader, and without WebGL.
 */
export function RoomsExperience({ lang }: { lang: LocaleCode }) {
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  useEffect(() => {
    setProfile(isWebGLAvailable() ? detectQualityProfile() : 'accessible');
  }, []);

  const activeRoom = activeRoomId
    ? ROOMS.find((room) => room.id === activeRoomId) ?? null
    : null;
  const enterLabel = lang === 'fa' ? 'ورود' : 'Enter';
  const backLabel = lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the atrium';

  return (
    <section aria-labelledby="rooms-title" className="space-y-5" data-testid="rooms-experience">
      <div className="space-y-1">
        <h2 id="rooms-title" className="display-hero text-slate-50">
          {lang === 'fa' ? 'اتاق‌های روان‌پلاس' : 'The rooms of RavanPlus'}
        </h2>
        <p className="text-sm text-[var(--text-muted-warm)]">
          {lang === 'fa'
            ? 'یک راهرو و هشت اتاق. روی هر در ورودی ضربه بزنید تا وارد شوید.'
            : 'One atrium and eight rooms. Open a doorway to step inside.'}
        </p>
      </div>

      {profile !== 'accessible' && (
        <Suspense
          fallback={
            <div className="spatial-glass flex h-[380px] items-center justify-center rounded-[28px] text-sm text-slate-300">
              {lang === 'fa' ? 'در حال آماده‌سازی اتاق‌ها…' : 'Preparing the rooms…'}
            </div>
          }
        >
          <RoomsScene
            lang={lang}
            profile={profile === 'high' ? 'high' : 'balanced'}
            activeRoomId={activeRoomId}
            onSelect={setActiveRoomId}
          />
        </Suspense>
      )}

      {activeRoom && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.04] p-4"
          data-testid="rooms-active"
        >
          <div className="space-y-0.5">
            <p className="font-display text-sm font-semibold text-slate-50">
              {lang === 'fa' ? activeRoom.nameFa : activeRoom.nameEn}
            </p>
            <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]">
              {lang === 'fa' ? activeRoom.purposeFa : activeRoom.purposeEn}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveRoomId(null)}
            data-testid="rooms-back"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10"
          >
            {backLabel}
          </button>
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
                  {active ? backLabel : enterLabel}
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
