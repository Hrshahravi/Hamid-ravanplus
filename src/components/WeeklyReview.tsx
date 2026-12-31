import { CalendarCheck, Printer, Quote, Wind, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MOOD_PRESETS } from '../data/platformsData';
import { localizeMood } from '../i18n/translations';
import type { LocaleCode } from '../types/mindsync';
import { parseDateKey, type CheckInEntry } from '../utils/checkIn';
import {
  GRATITUDE_NOTE_MAX,
  buildWeeklyReview,
  readBreathingLog,
  readGratitudeNotes,
  recordGratitudeNote,
  type GratitudeNote,
} from '../utils/weeklyReview';

/*
 * The private weekly review, computed on this device from this browser only.
 *
 * It gathers the last seven days of check-ins, breathing minutes and gratitude
 * notes, and shows one quiet reflection prompt. An empty week gets a plain
 * invitation to start today's check-in instead of an empty chart.
 */
interface WeeklyReviewProps {
  lang: LocaleCode;
  entries: CheckInEntry[];
  /** True while the journal vault is locked, so the week's entries are not readable. */
  locked: boolean;
  onStartCheckIn: () => void;
  /** Closes the panel and starts the today screen's 4-2-6 breathing session. */
  onStartBreathing: () => void;
  onClose: () => void;
}

export function WeeklyReview({
  lang,
  entries,
  locked,
  onStartCheckIn,
  onStartBreathing,
  onClose,
}: WeeklyReviewProps) {
  const fa = lang === 'fa';
  const locale = fa ? 'fa-IR' : 'en-US';
  const [gratitude, setGratitude] = useState<GratitudeNote[]>(() => readGratitudeNotes());
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  const data = useMemo(
    () =>
      buildWeeklyReview(
        locked ? [] : entries,
        readBreathingLog(),
        locked ? [] : gratitude,
        new Date(),
        fa ? 'fa' : 'en',
      ),
    [entries, gratitude, locked, fa],
  );

  const moodLabel = (id: CheckInEntry['mood']) =>
    localizeMood(id, lang, MOOD_PRESETS.find((preset) => preset.id === id) ?? MOOD_PRESETS[0]).label;

  const moods = Array.from(new Set(data.days.flatMap((day) => (day.mood ? [day.mood] : []))));

  // The week alone is printed, whether the button or the browser's own menu asks.
  useEffect(() => {
    const before = () => document.body.classList.add('printing-weekly');
    const after = () => document.body.classList.remove('printing-weekly');
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      document.body.classList.remove('printing-weekly');
    };
  }, []);

  const printReview = () => {
    document.body.classList.add('printing-weekly');
    window.print();
  };

  const startBreathing = () => {
    onClose();
    onStartBreathing();
  };

  const saveGratitude = () => {
    const trimmed = note.trim();
    if (trimmed.length < 2) return;
    const next = recordGratitudeNote(trimmed);
    setGratitude(next);
    setNote('');
    setSaved(true);
  };

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-review-title"
      data-testid="weekly-review"
      data-print-root="weekly"
    >
      <div
        dir={fa ? 'rtl' : 'ltr'}
        data-print-sheet="weekly"
        className="spatial-glass relative max-h-[92vh] max-h-[92dvh] w-full max-w-xl touch-pan-y overflow-y-auto overscroll-contain rounded-t-3xl p-4 focus:outline-none sm:rounded-3xl sm:p-5"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={fa ? 'بستن مرور هفتگی' : 'Close the weekly review'}
          data-testid="weekly-review-close"
          className={`liquid-pill absolute top-3 inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl text-slate-200 hover:bg-white/15 ${
            fa ? 'right-3' : 'left-3'
          }`}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
        {!locked && (
          <button
            type="button"
            onClick={printReview}
            aria-label={fa ? 'چاپ مرور هفتگی' : 'Print the weekly review'}
            data-testid="weekly-review-print"
            className={`liquid-pill absolute top-3 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15 ${
              fa ? 'left-3' : 'right-3'
            }`}
          >
            <Printer aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
            <span>{fa ? 'چاپ' : 'Print'}</span>
          </button>
        )}

        <div className="space-y-1 px-12 text-center">
          <h2 id="weekly-review-title" className="font-display text-base font-semibold text-slate-50">
            {fa ? 'مرور هفتگی خصوصی' : 'My private week'}
          </h2>
          <p className="text-[11px] leading-relaxed text-slate-400" data-print-hide="true">
            {fa
              ? 'فقط از داده‌های همین مرورگر؛ چیزی جایی فرستاده نمی‌شود.'
              : 'From this browser’s own data only; nothing is sent anywhere.'}
          </p>
        </div>

        {locked ? (
          <div className="mt-5 space-y-3 text-center">
            <p className="text-sm leading-relaxed text-slate-200">
              {fa
                ? 'دفتر امروز قفل است؛ برای دیدن مرور این هفته، اول دفتر را در بخش ثبت حال باز کنید.'
                : 'The journal is locked; unlock it in the daily check-in section to see this week’s review.'}
            </p>
            <button
              type="button"
              onClick={onStartCheckIn}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100"
            >
              <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5" />
              {fa ? 'رفتن به ثبت حال امروز' : 'Go to today’s check-in'}
            </button>
          </div>
        ) : data.empty ? (
          <div className="mt-5 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-center">
            <p className="text-sm leading-relaxed text-slate-100">
              {fa
                ? 'این هفته هنوز حالی ثبت نشده است. از همین امروز شروع کنید؛ فقط یک انتخاب کوچک کافی است.'
                : 'Nothing is recorded this week yet. Start today — one small choice is enough.'}
            </p>
            <button
              type="button"
              onClick={onStartCheckIn}
              data-testid="weekly-start-checkin"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100"
            >
              <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5" />
              {fa ? 'ثبت حال امروز' : 'Start today’s check-in'}
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <ul className="grid grid-cols-7 gap-1" data-testid="weekly-days">
              {data.days.map((day) => {
                const preset = day.mood
                  ? MOOD_PRESETS.find((item) => item.id === day.mood)
                  : undefined;
                const date = parseDateKey(day.date);
                const weekday = date.toLocaleDateString(locale, { weekday: 'narrow' });
                const label = day.mood
                  ? `${date.toLocaleDateString(locale, { weekday: 'short' })}: ${moodLabel(day.mood)}`
                  : fa
                    ? `${date.toLocaleDateString(locale, { weekday: 'short' })}: بدون ثبت حال`
                    : `${date.toLocaleDateString(locale, { weekday: 'short' })}: no check-in`;
                return (
                  <li
                    key={day.date}
                    aria-label={label}
                    title={label}
                    data-testid="weekly-day"
                    className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-0.5 py-2"
                  >
                    <span aria-hidden="true" className="weekly-weekday-short text-[10px] text-slate-400">
                      {date.toLocaleDateString(locale, { weekday: 'short' })}
                    </span>
                    <span aria-hidden="true" className="weekly-weekday-narrow text-[10px] text-slate-400">
                      {weekday}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 rounded-full border border-white/15"
                      style={{
                        background: preset ? preset.accentHex : 'transparent',
                        opacity: preset ? 0.9 : 0.4,
                      }}
                    />
                    <span aria-hidden="true" className="font-mono text-[10px] text-slate-500">
                      {date.getDate()}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div
              className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center"
              data-testid="weekly-summary"
            >
              <div>
                <p className="font-mono text-lg font-semibold text-sky-100">
                  {data.checkInDays}
                  <span className="text-xs text-slate-400"> / 7</span>
                </p>
                <p className="text-[11px] text-slate-300">
                  {fa ? 'روز ثبت حال' : 'days checked in'}
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-emerald-100">
                  {data.breathingMinutes}
                </p>
                <p className="text-[11px] text-slate-300">
                  {fa ? 'دقیقه تنفس' : 'breathing minutes'}
                </p>
              </div>
              <button
                type="button"
                onClick={startBreathing}
                data-testid="weekly-start-breathing"
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-300/20 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/30"
              >
                <Wind aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{fa ? 'شروع تنفس ۴-۲-۶' : 'Start 4-2-6 breathing'}</span>
              </button>
            </div>

            {moods.length > 0 && (
              <p
                className="text-xs leading-relaxed text-slate-300"
                data-testid="weekly-moods"
                data-print-hide="true"
              >
                <span className="text-slate-400">{fa ? 'حال‌های این هفته: ' : 'Moods this week: '}</span>
                {moods.map((mood) => moodLabel(mood)).join(fa ? '، ' : ', ')}
              </p>
            )}

            <section
              aria-labelledby="weekly-gratitude-title"
              className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5"
            >
              <h3 id="weekly-gratitude-title" className="text-xs font-semibold text-sky-200">
                {fa ? 'سپاسگزاری‌های این هفته' : 'Gratitude this week'}
              </h3>
              {data.gratitude.length > 0 ? (
                <ul className="space-y-1.5" data-testid="weekly-gratitude-list">
                  {data.gratitude.map((text, index) => (
                    <li
                      key={`${index}-${text.slice(0, 12)}`}
                      data-testid="weekly-gratitude-note"
                      className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-100"
                    >
                      <Quote aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-sky-300" />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {fa
                    ? 'هنوز سپاسگزاری‌ای در این هفته نوشته نشده است.'
                    : 'No gratitude note is written this week yet.'}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row" data-print-hide="true">
                <label htmlFor="weekly-gratitude-input" className="sr-only">
                  {fa ? 'یک سپاسگزاری کوتاه برای امروز' : 'A short gratitude for today'}
                </label>
                <input
                  id="weekly-gratitude-input"
                  data-testid="weekly-gratitude-input"
                  type="text"
                  maxLength={GRATITUDE_NOTE_MAX}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setSaved(false);
                  }}
                  placeholder={fa ? 'یک چیز کوچک که امروز سپاسگزارش هستی…' : 'One small thing you are grateful for today…'}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={saveGratitude}
                  disabled={note.trim().length < 2}
                  data-testid="weekly-gratitude-save"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-emerald-300/20 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {fa ? 'ذخیره در همین مرورگر' : 'Save in this browser'}
                </button>
              </div>
              {saved && (
                <p role="status" className="text-[11px] text-emerald-200" data-print-hide="true">
                  {fa ? 'سپاسگزاری امروز ذخیره شد.' : 'Today’s gratitude was saved.'}
                </p>
              )}
            </section>

            <section
              aria-labelledby="weekly-prompt-title"
              data-testid="weekly-prompt"
              className="space-y-1.5 rounded-2xl border border-sky-300/25 bg-sky-300/[0.06] p-3.5"
            >
              <h3 id="weekly-prompt-title" className="text-xs font-semibold text-sky-200">
                {fa ? 'یک پرسش آرام برای این هفته' : 'One quiet question for this week'}
              </h3>
              <p className="text-sm leading-relaxed text-slate-100">{data.prompt}</p>
            </section>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}
