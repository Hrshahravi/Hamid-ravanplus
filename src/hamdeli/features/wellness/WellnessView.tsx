import React, { useState } from 'react';
import { Check, Download, Lock, Plus, Trash2 } from 'lucide-react';
import { faCount, faNum } from '../../fa';
import { GlassButton, GlassCard, GlassInput, GlassTab, HolographicPanel } from '../../components/ds/LiquidGlass';
import { computeWellnessStats } from '../../domain/rules';
import type { JournalEntry, MindverseAppState } from '../../domain/types';

function faJournalType(type: JournalEntry['type']): string {
  switch (type) {
    case 'sleep':
      return 'خواب';
    case 'gratitude':
      return 'شکرگزاری';
    case 'note':
      return 'یادداشت';
    default:
      return 'خلق';
  }
}

export const WellnessView: React.FC<{
  state: MindverseAppState;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
}> = ({ state, onUpdateState }) => {
  const [entryType, setEntryType] = useState<JournalEntry['type']>('mood');
  const [moodScore, setMoodScore] = useState(4);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [entryText, setEntryText] = useState('');
  const [newHabitTitle, setNewHabitTitle] = useState('');

  const stats = computeWellnessStats(state.wellness);

  const handleSaveEntry = () => {
    if (!entryText.trim()) return;
    const entry: JournalEntry = {
      id: `j-${Date.now()}`,
      type: entryType,
      moodScore: entryType === 'mood' ? moodScore : undefined,
      sleepHours: entryType === 'sleep' ? sleepHours : undefined,
      text: entryText.trim(),
      createdAt: 'همین حالا',
    };
    onUpdateState((prev) => ({
      ...prev,
      wellness: {
        ...prev.wellness,
        journals: [entry, ...prev.wellness.journals],
      },
    }));
    setEntryText('');
  };

  const handleExportPrivateData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      privacyNotice: 'خروجی خصوصی سلامت شخصی — هرگز به‌صورت عمومی به اشتراک گذاشته نمی‌شود.',
      storage: 'local-browser-only',
      wellness: state.wellness,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mindverse-private-wellness-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddHabit = () => {
    if (!newHabitTitle.trim()) return;
    onUpdateState((prev) => ({
      ...prev,
      wellness: {
        ...prev.wellness,
        habits: [
          ...prev.wellness.habits,
          {
            id: `h-${Date.now()}`,
            title: newHabitTitle.trim(),
            cadence: 'روزانه',
            streak: 0,
            completedToday: false,
          },
        ],
      },
    }));
    setNewHabitTitle('');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#248763] dark:text-[#6cc4a1]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خزانهٔ خصوصی · جدا از فیدهای اجتماعی</span>
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            خزانهٔ سلامت شخصی
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <GlassButton size="sm" variant="secondary" onClick={handleExportPrivateData}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            خروجی JSON
          </GlassButton>
          <GlassButton
            size="sm"
            variant="danger"
            onClick={() =>
              onUpdateState((prev) => ({
                ...prev,
                wellness: { journals: [], habits: [], meditationLogs: [], goals: [] },
              }))
            }
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            پاک کردن گزارش‌ها
          </GlassButton>
        </div>
      </div>

      {/* Calm Private Summary Band */}
      <HolographicPanel className="p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="space-y-1">
          <span className="text-xs text-[var(--mv-ink-secondary)]">میانگین خلق</span>
          <div className="font-mono-tabular text-2xl font-semibold">
            {stats.avgMood ? `${faNum(stats.avgMood)} از ۵` : '—'}
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-xs text-[var(--mv-ink-secondary)]">میانگین خواب</span>
          <div className="font-mono-tabular text-2xl font-semibold">
            {stats.avgSleep ? `${faNum(stats.avgSleep)} ساعت` : '—'}
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-xs text-[var(--mv-ink-secondary)]">دقیقه‌های ذهن‌آگاهی</span>
          <div className="font-mono-tabular text-2xl font-semibold">
            {faCount(stats.totalMeditationMinutes)} دقیقه
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-xs text-[var(--mv-ink-secondary)]">عادت‌های روزانه</span>
          <div className="font-mono-tabular text-2xl font-semibold">
            {faCount(stats.completedHabitsToday)} / {faCount(stats.totalHabits)}
          </div>
        </div>
      </HolographicPanel>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Daily Check-In & Journals */}
        <div className="lg:col-span-7 space-y-5">
          <GlassCard className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">دفترچه و ثبت روزانهٔ خصوصی</h2>
              <GlassTab
                layoutId="wellness-entry-type"
                value={entryType}
                onChange={setEntryType}
                items={[
                  { id: 'mood', label: 'خلق' },
                  { id: 'sleep', label: 'خواب' },
                  { id: 'gratitude', label: 'شکرگزاری' },
                  { id: 'note', label: 'یادداشت' },
                ]}
              />
            </div>

            {entryType === 'mood' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--mv-ink-secondary)]">خلق (۱ تا ۵):</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMoodScore(n)}
                    aria-label={`خلق ${faNum(n)} از ۵`}
                    className={`w-9 h-9 rounded-full font-mono-tabular font-medium cursor-pointer transition ${
                      moodScore === n
                        ? 'bg-[#6cc4a1] text-[#030407]'
                        : 'bg-black/[0.04] dark:bg-white/[0.06]'
                    }`}
                  >
                    {faNum(n)}
                  </button>
                ))}
              </div>
            )}

            {entryType === 'sleep' && (
              <div className="flex items-center gap-3 text-xs">
                <label htmlFor="sleep-hours-input">مدت خواب (ساعت):</label>
                <GlassInput
                  id="sleep-hours-input"
                  type="number"
                  min={0}
                  max={16}
                  step={0.5}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Number(e.target.value))}
                  className="w-24 font-mono-tabular"
                />
              </div>
            )}

            <textarea
              rows={3}
              value={entryText}
              onChange={(e) => setEntryText(e.target.value)}
              placeholder="خصوصی برای خودتان بنویسید — هرگز به امتیاز عمومی یا سیگنال تبلیغاتی تبدیل نمی‌شود..."
              aria-label="بازتاب خصوصی دفترچه"
              className="w-full rounded-2xl p-3.5 text-sm bg-black/[0.04] dark:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#7cc6ee]/50"
            />

            <GlassButton size="sm" variant="primary" onClick={handleSaveEntry}>
              ذخیرهٔ یادداشت خصوصی
            </GlassButton>
          </GlassCard>

          <div className="space-y-3">
            {state.wellness.journals.length === 0 ? (
              <GlassCard className="p-6 text-center text-sm text-[var(--mv-ink-secondary)]">
                هنوز یادداشت خصوصی ندارید. اولین خلق، خواب یا شکرگزاری‌تان را بالا ثبت کنید.
              </GlassCard>
            ) : (
              state.wellness.journals.map((j) => (
                <GlassCard key={j.id} className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--mv-ink-secondary)]">
                    <span className="font-medium text-[#1a5b92] dark:text-[#7cc6ee]">
                      {faJournalType(j.type)}
                      {j.moodScore ? ` · خلق ${faNum(j.moodScore)} از ۵` : ''}
                      {j.sleepHours ? ` · ${faNum(j.sleepHours)} ساعت` : ''}
                    </span>
                    <span>{j.createdAt}</span>
                  </div>
                  <p className="text-sm leading-relaxed">{j.text}</p>
                </GlassCard>
              ))
            )}
          </div>
        </div>

        {/* Habits & Meditation History */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="p-6 space-y-4">
            <h2 className="text-base font-semibold">پیگیری آرام عادت‌ها</h2>
            <div className="space-y-2">
              {state.wellness.habits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={h.completedToday}
                  onClick={() =>
                    onUpdateState((prev) => ({
                      ...prev,
                      wellness: {
                        ...prev.wellness,
                        habits: prev.wellness.habits.map((item) =>
                          item.id === h.id
                            ? {
                                ...item,
                                completedToday: !item.completedToday,
                                streak: !item.completedToday
                                  ? item.streak + 1
                                  : Math.max(0, item.streak - 1),
                              }
                            : item
                        ),
                      },
                    }))
                  }
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#7cc6ee]/12 text-start transition cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium">{h.title}</div>
                    <div className="text-xs text-[var(--mv-ink-secondary)]">
                      {h.cadence} · {faCount(h.streak)} روز پشت‌سرهم
                    </div>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center ${
                      h.completedToday
                        ? 'bg-[#6cc4a1] text-[#030407]'
                        : 'bg-black/10 dark:bg-white/10'
                    }`}
                  >
                    {h.completedToday && <Check className="w-4 h-4" />}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <GlassInput
                value={newHabitTitle}
                onChange={(e) => setNewHabitTitle(e.target.value)}
                placeholder="افزودن عادت روزانهٔ تازه..."
                aria-label="عنوان عادت تازه"
              />
              <GlassButton size="sm" variant="primary" onClick={handleAddHabit} aria-label="افزودن عادت">
                <Plus className="w-4 h-4" />
              </GlassButton>
            </div>
          </GlassCard>

          <GlassCard className="p-6 space-y-3">
            <h2 className="text-base font-semibold">تاریخچهٔ مراقبه</h2>
            {state.wellness.meditationLogs.length === 0 ? (
              <p className="text-xs text-[var(--mv-ink-secondary)]">
                برای ثبت اینجا، یک جلسه در بخش مراقبه کامل کنید.
              </p>
            ) : (
              state.wellness.meditationLogs.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">{m.worldName}</div>
                    <div className="text-[var(--mv-ink-secondary)]">{m.pattern}</div>
                  </div>
                  <div className="text-start font-mono-tabular">
                    <div>{faCount(m.durationMinutes)} دقیقه</div>
                    <div className="text-[var(--mv-ink-secondary)]">{m.completedAt}</div>
                  </div>
                </div>
              ))
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
};
