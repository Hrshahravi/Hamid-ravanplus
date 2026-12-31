import {
  Anchor,
  Bell,
  BellOff,
  CalendarCheck,
  CheckCircle2,
  CloudRain,
  Download,
  Flame,
  Lock,
  LockOpen,
  Sun,
  Trash2,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { MOOD_PRESETS } from '../data/platformsData';
import { CheckInApi } from '../hooks/useCheckIn';
import { EXTRA_STRINGS } from '../i18n/extra';
import { localizeMood } from '../i18n/translations';
import { LocaleCode, MoodId } from '../types/mindsync';
import { CHECKIN_NOTE_MAX, computeStreak, lastNDays, toDateKey, parseDateKey } from '../utils/checkIn';
import { GRATITUDE_NOTE_MAX, readGratitudeNotes, recordGratitudeNote } from '../utils/weeklyReview';
import { WeeklyReview } from './WeeklyReview';

const MOOD_ICONS: Record<MoodId, typeof Sun> = {
  radiant: Sun,
  calm: Waves,
  anxious: Wind,
  sad: CloudRain,
  overwhelmed: Anchor,
};

interface DailyCheckInProps {
  lang: LocaleCode;
  selectedMood: MoodId;
  onSelectMood: (mood: MoodId) => void;
  checkIn: CheckInApi;
  /** Starts the today screen's 4-2-6 breathing session from inside the weekly review. */
  onStartBreathing: () => void;
}

export function DailyCheckIn({
  lang,
  selectedMood,
  onSelectMood,
  checkIn,
  onStartBreathing,
}: DailyCheckInProps) {
  const t = EXTRA_STRINGS[lang].checkIn;
  const locale = lang === 'fa' ? 'fa-IR' : undefined;
  const { entries, reminder, storageError, notif } = checkIn;

  const [note, setNote] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [consent, setConsent] = useState(false);
  const [exported, setExported] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [gratitudeNote, setGratitudeNote] = useState(() => {
    const today = toDateKey(new Date());
    return readGratitudeNotes().find((note) => note.date === today)?.text ?? '';
  });
  const [gratitudeSaved, setGratitudeSaved] = useState(false);

  const saveGratitude = () => {
    const trimmed = gratitudeNote.trim();
    if (trimmed.length < 2) {
      setGratitudeSaved(false);
      return;
    }
    recordGratitudeNote(trimmed);
    setGratitudeNote(trimmed);
    setGratitudeSaved(true);
  };

  const startTodayCheckIn = () => {
    setWeeklyOpen(false);
    window.setTimeout(() => {
      const el = document.getElementById('daily-check-in');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el?.focus({ preventScroll: true });
    }, 60);
  };

  const now = new Date();
  const todayKey = toDateKey(now);
  const todayEntry = entries.find((e) => e.date === todayKey);
  const days = lastNDays(entries, now, 7);
  const streak = computeStreak(entries, now);

  useEffect(() => {
    if (todayEntry) setNote(todayEntry.note);
    // Prefill once per saved entry, never while the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayEntry?.savedAt]);

  // Locking must clear the note from the visible field, not only from storage.
  useEffect(() => {
    if (checkIn.vault === 'locked') setNote('');
  }, [checkIn.vault]);

  const moodLabel = (id: MoodId) =>
    localizeMood(id, lang, MOOD_PRESETS.find((p) => p.id === id) ?? MOOD_PRESETS[0]).label;

  const handleSave = () => {
    checkIn.saveToday(selectedMood, note);
    setJustSaved(true);
    setDeleted(false);
  };

  const handleDelete = () => {
    checkIn.clearAll();
    setConfirmDelete(false);
    setJustSaved(false);
    setNote('');
    setPassphrase('');
    setExported(false);
    setDeleted(true);
  };

  const needsConsent = checkIn.vault === 'off';
  const canSubmitVault =
    passphrase.length >= 8 &&
    !vaultBusy &&
    (consent || checkIn.vaultConsent === 'granted');

  const handleVaultSubmit = async () => {
    if (!canSubmitVault) return;
    setVaultBusy(true);
    setExported(false);
    if (checkIn.vault === 'off') {
      await checkIn.enableVault(passphrase);
    } else {
      await checkIn.unlockVault(passphrase);
    }
    setVaultBusy(false);
    setPassphrase('');
  };

  const handleExport = async () => {
    const json = await checkIn.exportData();
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ravanplus-journal-${toDateKey(new Date())}.json`;
      link.rel = 'noopener';
      link.click();
      URL.revokeObjectURL(url);
      setExported(true);
    } catch {
      setExported(false);
    }
  };

  const notifMessage = !reminder.enabled
    ? ''
    : notif === 'granted'
      ? t.notifGranted
      : notif === 'denied'
        ? t.notifDenied
        : notif === 'unsupported'
          ? t.notifUnsupported
          : '';

  return (
    <>
    <section
      id="daily-check-in"
      tabIndex={-1}
      aria-labelledby="daily-check-in-title"
      className="spatial-glass space-y-5 rounded-3xl p-6 focus:outline-none"
      data-testid="daily-check-in"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="liquid-pill flex h-9 w-9 items-center justify-center rounded-xl text-sky-300">
            <CalendarCheck aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 id="daily-check-in-title" className="font-display text-base font-semibold text-slate-50">
              {t.heading}
            </h2>
            <p className="text-xs text-slate-400">{t.subheading}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium ${
              todayEntry
                ? 'border border-emerald-300/40 bg-emerald-300/15 text-emerald-100'
                : 'liquid-pill text-slate-300'
            }`}
          >
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            {todayEntry ? t.todayDone : t.todayPending}
          </span>
          <span className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium text-amber-100">
            <Flame aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
            {t.streak(streak)}
          </span>
          <button
            type="button"
            onClick={() => setWeeklyOpen(true)}
            data-testid="open-weekly-review"
            className="liquid-pill inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium text-sky-100 hover:bg-white/15"
          >
            <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
            {lang === 'fa' ? 'مرور هفتگی' : 'Weekly review'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Log today */}
        <div className="space-y-3 lg:col-span-5">
          <div role="group" aria-label={t.moodGroup} className="flex flex-wrap gap-2">
            {MOOD_PRESETS.map((preset) => {
              const active = preset.id === selectedMood;
              const Icon = MOOD_ICONS[preset.id];
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onSelectMood(preset.id);
                    setJustSaved(false);
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-sky-200 text-slate-950 shadow-md shadow-sky-400/20'
                      : 'liquid-pill text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{moodLabel(preset.id)}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="check-in-note" className="text-xs font-medium text-slate-300">
              {t.noteLabel}
            </label>
            <textarea
              id="check-in-note"
              rows={2}
              maxLength={CHECKIN_NOTE_MAX}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setJustSaved(false);
              }}
              placeholder={t.notePlaceholder}
              className="w-full rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
            />
            <p className="text-end font-mono text-[11px] text-slate-500 tabular-nums" dir="ltr">
              {note.length}/{CHECKIN_NOTE_MAX}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="check-in-gratitude" className="text-xs font-medium text-slate-300">
              {lang === 'fa' ? 'سپاسگزاری امروز (اختیاری)' : 'Today’s gratitude (optional)'}
            </label>
            <textarea
              id="check-in-gratitude"
              data-testid="check-in-gratitude"
              rows={2}
              maxLength={GRATITUDE_NOTE_MAX}
              value={gratitudeNote}
              onChange={(e) => {
                setGratitudeNote(e.target.value);
                setGratitudeSaved(false);
              }}
              placeholder={
                lang === 'fa'
                  ? 'یک چیز کوچک که امروز سپاسگزارش هستی…'
                  : 'One small thing you are grateful for today…'
              }
              className="w-full rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] text-slate-500 tabular-nums" dir="ltr">
                {gratitudeNote.length}/{GRATITUDE_NOTE_MAX}
              </p>
              <button
                type="button"
                onClick={saveGratitude}
                disabled={gratitudeNote.trim().length < 2}
                data-testid="check-in-gratitude-save"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-300/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-300/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{lang === 'fa' ? 'ذخیرهٔ سپاسگزاری' : 'Save gratitude'}</span>
              </button>
            </div>
            <div aria-live="polite" className="min-h-[1rem] text-[11px]">
              {gratitudeSaved && (
                <p data-testid="check-in-gratitude-saved" className="text-emerald-300">
                  {lang === 'fa'
                    ? 'سپاسگزاری امروز ذخیره شد.'
                    : 'Today’s gratitude was saved.'}
                </p>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              {lang === 'fa'
                ? 'فقط در همین مرورگر می‌ماند و در مرور هفتگی همین روز دیده می‌شود.'
                : 'Kept in this browser only and shown in the weekly review for today.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            data-testid="check-in-save"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-200 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
          >
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{todayEntry ? t.updateBtn : t.saveBtn}</span>
          </button>

          <div aria-live="polite" className="min-h-[1.25rem] text-xs">
            {justSaved && !storageError && <p className="text-emerald-300">{t.savedMsg}</p>}
            {storageError && (
              <p role="alert" className="text-amber-300">
                {t.storageError}
              </p>
            )}
            {deleted && <p className="text-slate-300">{t.cleared}</p>}
          </div>
        </div>

        {/* History */}
        <div className="space-y-3 lg:col-span-4">
          <h3 className="text-xs font-semibold text-sky-200">{t.historyHeading}</h3>
          {entries.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
              {checkIn.vault === 'locked' ? t.vaultLockedHint : t.emptyHistory}
            </p>
          ) : (
            <ul className="grid grid-cols-7 gap-1.5" data-testid="check-in-history">
              {days.map(({ date, entry }) => {
                const preset = entry ? MOOD_PRESETS.find((p) => p.id === entry.mood) : undefined;
                const weekday = parseDateKey(date).toLocaleDateString(locale, { weekday: 'short' });
                const label = entry ? moodLabel(entry.mood) : t.noEntryDay;
                return (
                  <li
                    key={date}
                    aria-label={`${weekday}: ${label}`}
                    title={entry?.note ? `${label} — ${entry.note}` : label}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-1 py-2"
                  >
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 rounded-full border border-white/15"
                      style={{
                        background: preset ? preset.accentHex : 'transparent',
                        opacity: preset ? 0.9 : 0.4,
                      }}
                    />
                    <span aria-hidden="true" className="text-[10px] text-slate-400">
                      {weekday}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {(entries.length > 0 || checkIn.vault !== 'off') &&
            (confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-amber-100">
                <span className="flex-1">{t.clearConfirm}</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  data-testid="check-in-delete-confirm"
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-200 px-2.5 py-1 font-semibold text-slate-950"
                >
                  <Trash2 aria-hidden="true" className="h-3 w-3" />
                  {t.clearHistory}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="liquid-pill rounded-lg px-2.5 py-1"
                >
                  {t.reminderDismiss}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                data-testid="check-in-delete"
                className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-slate-300 hover:bg-white/15"
              >
                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                {t.clearHistory}
              </button>
            ))}
          <p className="text-[11px] text-slate-500">{t.privacy}</p>
        </div>

        {/* Reminder */}
        <div className="space-y-3 lg:col-span-3">
          <h3 className="text-xs font-semibold text-sky-200">{t.reminderHeading}</h3>
          <label className="flex items-center gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={reminder.enabled}
              onChange={(e) => checkIn.setReminderEnabled(e.target.checked)}
              data-testid="reminder-toggle"
              className="h-4 w-4 cursor-pointer accent-sky-300"
            />
            {reminder.enabled ? (
              <Bell aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <BellOff aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{t.reminderToggle}</span>
          </label>
          <div className="space-y-1.5">
            <label htmlFor="reminder-time" className="text-xs text-slate-300">
              {t.reminderTime}
            </label>
            <input
              id="reminder-time"
              type="time"
              value={reminder.time}
              onChange={(e) => checkIn.setReminderTime(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
            />
          </div>
          <p className="text-xs text-slate-400" aria-live="polite">
            {reminder.enabled ? t.reminderOn(reminder.time) : t.reminderOff}
          </p>
          {notifMessage && <p className="text-[11px] text-slate-500">{notifMessage}</p>}
        </div>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4" data-testid="journal-vault">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-sky-200">{t.vaultHeading}</h3>
          <span
            className="liquid-pill rounded-xl px-3 py-1.5 text-xs text-slate-300"
            data-testid="vault-state"
          >
            {checkIn.vault === 'off'
              ? t.vaultStateOff
              : checkIn.vault === 'locked'
                ? t.vaultStateLocked
                : t.vaultStateUnlocked}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">{t.vaultIntro}</p>

        {checkIn.vault === 'unlocked' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={checkIn.lockVault}
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-white/15"
            >
              <Lock aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{t.vaultLock}</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-white/15"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{t.vaultExport}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {needsConsent && (
              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-200">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked) checkIn.grantConsent();
                  }}
                  data-testid="vault-consent"
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-sky-300"
                />
                <span>{t.vaultConsent}</span>
              </label>
            )}

            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[12rem] flex-1 space-y-1.5">
                <label htmlFor="vault-passphrase" className="text-xs font-medium text-slate-300">
                  {t.vaultPassphrase}
                </label>
                <input
                  id="vault-passphrase"
                  type="password"
                  autoComplete="new-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 text-sm text-slate-100 focus:border-sky-300/60 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleVaultSubmit}
                disabled={!canSubmitVault}
                data-testid="vault-submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {checkIn.vault === 'off' ? (
                  <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <LockOpen aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>{checkIn.vault === 'off' ? t.vaultEnable : t.vaultUnlock}</span>
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">{t.vaultPassphraseHint}</p>
            {checkIn.vault === 'locked' && (
              <p className="text-xs text-amber-200">{t.vaultLockedHint}</p>
            )}
          </div>
        )}

        <div aria-live="polite" className="min-h-[1rem] text-xs">
          {checkIn.vaultError && (
            <p role="alert" className="text-amber-300">
              {t.vaultError}
            </p>
          )}
          {exported && <p className="text-emerald-300">{t.vaultExported}</p>}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">{t.vaultPrivacy}</p>
      </div>
    </section>
    {weeklyOpen && (
      <WeeklyReview
        lang={lang}
        entries={entries}
        locked={checkIn.vault === 'locked'}
        onStartCheckIn={startTodayCheckIn}
        onStartBreathing={onStartBreathing}
        onClose={() => setWeeklyOpen(false)}
      />
    )}
    </>
  );
}

interface ReminderBannerProps {
  lang: LocaleCode;
  visible: boolean;
  onOpen: () => void;
  onDismiss: () => void;
}

export function ReminderBanner({ lang, visible, onOpen, onDismiss }: ReminderBannerProps) {
  const t = EXTRA_STRINGS[lang].checkIn;
  if (!visible) return null;
  return (
    <div
      role="status"
      data-testid="reminder-banner"
      className="relative z-20 mx-auto mt-4 flex max-w-[1360px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-300/40 bg-sky-300/15 px-4 py-3 text-sm text-sky-50 backdrop-blur-xl"
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <Bell aria-hidden="true" className="h-4 w-4 text-sky-200" />
        {t.reminderBanner}
      </span>
      <span className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="rounded-xl bg-sky-200 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-100"
        >
          {t.saveBtn}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.reminderDismiss}
          className="liquid-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
          {t.reminderDismiss}
        </button>
      </span>
    </div>
  );
}
