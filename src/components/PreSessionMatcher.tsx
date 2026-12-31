import { useMemo, useState } from 'react';
import { HeartHandshake, Loader2, Search, Sparkles } from 'lucide-react';
import type { LocaleCode } from '../types/mindsync';
import { hasLiveChat, sendChatMessage } from '../api/chatClient';
import { explainMatch, matchSpecialtyLabels, matchTherapists } from '../utils/therapistMatch';

/*
 * Non-diagnostic pre-session matching.
 *
 * The visitor writes a few words; the panel ranks up to three real clinic
 * colleagues by the specialties the clinic states for them (see
 * src/utils/therapistMatch.ts) and explains why, never diagnosing. An optional
 * short note from Noor uses the existing Worker/Petros chat gateway, with a
 * transparent local fallback if the service is unavailable.
 */
export function PreSessionMatcher({ lang }: { lang: LocaleCode }) {
  const fa = lang === 'fa';
  const [open, setOpen] = useState(false);
  const [need, setNeed] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [notePending, setNotePending] = useState(false);
  const [noteKind, setNoteKind] = useState<'model' | 'local' | null>(null);
  const match = useMemo(() => (submitted ? matchTherapists(submitted) : null), [submitted]);

  const submit = () => {
    const trimmed = need.trim();
    if (!trimmed) return;
    setSubmitted(trimmed);
    setNote(null);
    setNoteKind(null);
  };

  const askNoor = () => {
    if (!submitted || notePending) return;
    if (!hasLiveChat()) {
      setNote(
        fa
          ? 'سرویس هوش مصنوعی در این نسخه در دسترس نیست؛ پیشنهادها بر اساس تخصص‌های ثبت‌شدهٔ کلینیک است.'
          : 'The AI service is not configured in this build; the suggestions use the clinic’s stated specialties.',
      );
      setNoteKind('local');
      return;
    }
    setNotePending(true);
    void (async () => {
      const outcome = await sendChatMessage({
        message: `در پیش‌مشاوره نوشتم: ${submitted}\nبدون تشخیص و بدون تجویز، در دو جملهٔ کوتاه همدلی کن و بگو با درمانگر دربارهٔ چه موضوعی صحبت کنم.`,
        lang,
        room: null,
      });
      setNotePending(false);
      if (outcome.kind === 'answer' || outcome.kind === 'identity') {
        setNote(outcome.text);
        setNoteKind('model');
        return;
      }
      setNote(
        fa
          ? 'یادداشت مدل در این لحظه در دسترس نبود؛ پیشنهادها بر اساس تخصص‌های ثبت‌شدهٔ کلینیک است.'
          : 'The model note was unavailable; the suggestions use the clinic’s stated specialties.',
      );
      setNoteKind('local');
    })();
  };

  return (
    <section data-testid="pre-session-matcher" className="spatial-glass space-y-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-200/85">
            <HeartHandshake aria-hidden="true" className="h-3.5 w-3.5" />
            {fa ? 'پیش‌مشاورهٔ غیرتشخیصی' : 'Non-diagnostic pre-session'}
          </p>
          <h2 className="font-display text-lg font-semibold text-slate-50">
            {fa ? 'نمی‌دانید از کدام درمانگر شروع کنید؟' : 'Not sure which colleague to start with?'}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
            {fa
              ? 'چند جمله دربارهٔ نیاز امروزتان بنویسید تا حداکثر سه درمانگر واقعی کلینیک را بر اساس تخصص‌های ثبت‌شدهٔ همان کلینیک پیشنهاد دهیم. این کار تشخیص نیست و انتخاب نهایی با شماست.'
              : 'Write a few words about what matters today; we suggest up to three real clinic colleagues using the clinic’s own stated specialties. This is not a diagnosis, and the final choice is yours.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          data-testid="pre-session-toggle"
          className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-sky-100 hover:bg-white/15"
        >
          <Search aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
          <span>{open ? (fa ? 'بستن پیش‌مشاوره' : 'Close pre-session') : fa ? 'شروع پیش‌مشاوره' : 'Start pre-session'}</span>
        </button>
      </div>

      {open && (
        <div className="space-y-3">
          <label htmlFor="pre-session-need" className="block text-xs text-slate-300">
            {fa ? 'چه چیزی امروز برایتان مهم است؟' : 'What matters to you today?'}
          </label>
          <textarea
            id="pre-session-need"
            data-testid="pre-session-need"
            rows={3}
            maxLength={600}
            value={need}
            onChange={(event) => setNeed(event.target.value)}
            placeholder={
              fa
                ? 'مثلاً: این روزها اضطراب و بی‌خوابی دارم و دنبال گفت‌وگو با یک متخصص هستم…'
                : 'For example: I have had anxiety and poor sleep lately and want to speak with a specialist…'
            }
            className="min-h-[88px] w-full resize-none rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={submit}
            disabled={!need.trim()}
            data-testid="pre-session-submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
          >
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{fa ? 'پیشنهاد درمانگر' : 'Suggest colleagues'}</span>
          </button>

          {match && (
            <div data-testid="pre-session-results" className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-xs leading-relaxed text-slate-300">{explainMatch(match, fa)}</p>
              {match.matches.length > 0 ? (
                <ul className="space-y-2">
                  {match.matches.map((item) => (
                    <li
                      key={item.therapist.id}
                      data-testid="pre-session-result"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-50">{item.therapist.nameFa}</p>
                        <p className="text-[11px] leading-relaxed text-slate-400">
                          {fa ? 'حوزه‌های تطبیق‌یافته: ' : 'Matched stated areas: '}
                          {matchSpecialtyLabels(item.matchedSpecialties, fa).join(' · ')}
                        </p>
                      </div>
                      <a
                        href={`#/pathways/${encodeURIComponent(item.therapist.id)}`}
                        className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-medium text-sky-100 hover:bg-white/15"
                      >
                        {fa ? 'مشاهدهٔ پروفایل' : 'View profile'}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-300">
                  {fa ? 'در حال حاضر پیشنهادی یافت نشد؛ فهرست کامل را ببینید.' : 'No match found; browse the full directory.'}
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-slate-400">
                {fa
                  ? 'تخصص‌ها از صفحهٔ عمومی کلینیک بینش نوین آمده است؛ تعرفه، ساعات کاری و ظرفیت هر درمانگر باید از کلینیک تأیید شود.'
                  : 'Specialties come from the Binesh Novin public page; fees, hours and availability of each colleague need confirmation from the clinic.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={askNoor}
                  disabled={notePending}
                  data-testid="pre-session-noor-note"
                  className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-sky-100 hover:bg-white/15 disabled:opacity-40"
                >
                  {notePending ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  <span>{fa ? 'یادداشت کوتاه از نور' : 'Short note from Noor'}</span>
                </button>
                <span className="text-[11px] text-slate-400">
                  {fa ? 'اختیاری؛ بدون تشخیص و بدون ارسال نام یا شماره.' : 'Optional; no diagnosis and no name or phone sent.'}
                </span>
              </div>
              {note && (
                <div
                  role="status"
                  data-testid="pre-session-note"
                  className="rounded-2xl border border-sky-300/25 bg-sky-300/[0.06] p-3 text-xs leading-relaxed text-slate-200"
                >
                  <p className="mb-1 text-[11px] text-sky-200">
                    {noteKind === 'model'
                      ? fa
                        ? 'یادداشت از مدل (Petros AI)'
                        : 'Note from the model (Petros AI)'
                      : fa
                        ? 'یادداشت محلی'
                        : 'Local note'}
                  </p>
                  {note}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
