import { lazy, Suspense, useEffect, useState } from 'react';
import { LocaleCode } from '../types/mindsync';
import { ROOMS } from '../three/rooms/roomsData';
import { detectQualityProfile, isWebGLAvailable, QualityProfile } from '../three/quality';

const RoomsScene = lazy(() => import('../three/rooms/RoomsScene'));

/**
 * The eight rooms of RavanPlus. When WebGL or motion is unavailable, or the 3D
 * chunk fails, the same rooms stay reachable as a plain list.
 */
export function RoomsExperience({ lang }: { lang: LocaleCode }) {
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  useEffect(() => {
    setProfile(isWebGLAvailable() ? detectQualityProfile() : 'accessible');
  }, []);

  return (
    <section aria-labelledby="rooms-title" className="space-y-5" data-testid="rooms-experience">
      <div className="space-y-1">
        <h2 id="rooms-title" className="display-hero text-slate-50">
          {lang === 'fa' ? 'اتاق‌های روان‌پلاس' : 'The rooms of RavanPlus'}
        </h2>
        <p className="text-sm text-[var(--text-muted-warm)]">
          {lang === 'fa'
            ? 'یک راهرو و هشت اتاق. روی هر در ورودی ضربه بزنید تا وارد شوید.'
            : 'One atrium and eight rooms. Tap a doorway to step inside.'}
        </p>
      </div>

      {profile === 'accessible' ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="rooms-list">
          {ROOMS.map((room) => (
            <li
              key={room.id}
              className="spatial-glass space-y-1.5 rounded-2xl p-4"
              style={{ borderColor: `${room.accentHex}44` }}
            >
              <p className="font-display text-sm font-semibold text-slate-50">
                {lang === 'fa' ? room.nameFa : room.nameEn}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]">
                {lang === 'fa' ? room.purposeFa : room.purposeEn}
              </p>
            </li>
          ))}
        </ul>
      ) : (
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

      <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]/80">
        {lang === 'fa'
          ? 'این اتاق‌ها محیط‌های آرامش و آموزش‌اند، نه خدمات اورژانس. برای تشخیص یا درمان با متخصص دارای مجوز تماس بگیرید.'
          : 'These rooms are calm and learning spaces, not emergency care. For assessment or treatment, reach a licensed professional.'}
      </p>
    </section>
  );
}
