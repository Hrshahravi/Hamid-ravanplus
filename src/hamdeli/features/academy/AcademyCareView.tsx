import React, { useMemo, useState } from 'react';
import { mvAsset } from '../../media';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  MapPin,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  faCompanionMode,
  faCount,
  faEventCategory,
  faNum,
  faSpecialty,
} from '../../fa';
import { SafeMediaImage } from '../../components/ds/GlassPrimitives';
import { GlassButton, GlassCard, GlassInput, GlassTab } from '../../components/ds/LiquidGlass';
import {
  buildEducationalCompanionReply,
  canAppearInLocalDiscovery,
  canJoinClub,
} from '../../domain/rules';
import { ACADEMY_DOMAINS, SEED_ARTICLES, VERIFIED_EXPERTS } from '../../domain/seedData';
import type { CompanionMode, MindverseAppState, UserPersona } from '../../domain/types';

export const AcademyCareView: React.FC<{
  state: MindverseAppState;
  currentUser: UserPersona;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
  onOpenCrisis: () => void;
}> = ({ state, currentUser, onUpdateState, onOpenCrisis }) => {
  const [tab, setTab] = useState<'academy' | 'companion' | 'experts' | 'events'>('academy');
  const [selectedDomain, setSelectedDomain] = useState<string>('All');
  const [activeArticleId, setActiveArticleId] = useState<string>(SEED_ARTICLES[0].id);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);

  const [aiMode, setAiMode] = useState<CompanionMode>('psychology');
  const [aiInput, setAiInput] = useState('');

  const [bookingConfirm, setBookingConfirm] = useState<string | null>(null);

  const [showEventForm, setShowEventForm] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('سه‌شنبهٔ آینده · ۱۹:۰۰');

  const filteredArticles = useMemo(() => {
    if (selectedDomain === 'All') return SEED_ARTICLES;
    return SEED_ARTICLES.filter((a) => a.domain === selectedDomain);
  }, [selectedDomain]);

  const activeArticle =
    filteredArticles.find((a) => a.id === activeArticleId) ?? filteredArticles[0] ?? SEED_ARTICLES[0];

  const handleAskCompanion = () => {
    const q = aiInput.trim();
    if (!q) return;

    const reply = buildEducationalCompanionReply(aiMode, q, currentUser.ageTier, SEED_ARTICLES);
    onUpdateState((prev) => ({
      ...prev,
      companionHistory: [
        ...prev.companionHistory,
        {
          id: `ai-u-${Date.now()}`,
          sender: 'user',
          mode: aiMode,
          text: q,
          createdAt: 'همین حالا',
        },
        {
          id: `ai-c-${Date.now() + 1}`,
          sender: 'companion',
          mode: aiMode,
          text: reply.text,
          citations: reply.citations,
          crisisTriggered: reply.crisisTriggered,
          createdAt: 'همین حالا',
        },
      ],
    }));
    setAiInput('');
    if (reply.crisisTriggered) {
      onOpenCrisis();
    }
  };

  const handleBookExpert = (expertId: string, expertName: string, slotLabel: string) => {
    onUpdateState((prev) => ({
      ...prev,
      bookings: [
        {
          id: `bk-${Date.now()}`,
          expertId,
          expertName,
          slotLabel,
          mode: 'Video Sanctuary',
          createdAt: 'همین حالا',
        },
        ...prev.bookings,
      ],
    }));
    setBookingConfirm(`درخواست جلسه با ${expertName} (${slotLabel}) ثبت شد.`);
  };

  const handleCreateEvent = () => {
    if (!newEventTitle.trim()) return;
    onUpdateState((prev) => ({
      ...prev,
      events: [
        {
          id: `ev-${Date.now()}`,
          title: newEventTitle.trim(),
          category: 'Workshop',
          mode: 'online',
          locationLabel: 'اتاق پناهگاه آنلاین',
          startsAt: newEventDate,
          hostName: currentUser.displayName,
          ageTierMin: currentUser.ageTier,
          rsvpCount: 1,
          isRsvped: true,
          description: 'کارگاه آموزشی ذهن‌آگاهی و روان‌شناسی که به‌دست جامعه برگزار می‌شود.',
        },
        ...prev.events,
      ],
    }));
    setNewEventTitle('');
    setShowEventForm(false);
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--mv-ink-secondary)]">آکادمی، مراقبت و گردهمایی‌ها</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            آموزش و راهنمایی مبتنی بر شواهد
          </h1>
        </div>

        <GlassTab
          layoutId="academy-care-tab"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'academy', label: 'آکادمی (۱۸)' },
            { id: 'companion', label: 'همراه هوشمند' },
            { id: 'experts', label: 'متخصصان' },
            { id: 'events', label: 'رویدادها' },
          ]}
        />
      </div>

      {/* Persian Non-Diagnostic Educational Notice */}
      <GlassCard tier="thin" className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--mv-ink-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[#e9b86b] shrink-0" aria-hidden="true" />
          <span>
            فقط جنبهٔ آموزشی دارد — مقاله‌های MINDVERSE و همراه هوشمند بیماری تشخیص نمی‌دهند و درمانی تجویز نمی‌کنند.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenCrisis}
          className="text-rose-500 dark:text-rose-300 font-medium hover:underline cursor-pointer"
        >
          منابع بحران
        </button>
      </GlassCard>

      {tab === 'academy' && (
        <div className="space-y-6">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mv-scroll-clean">
            <button
              type="button"
              onClick={() => setSelectedDomain('All')}
              className={`px-3.5 py-2 rounded-full text-xs whitespace-nowrap shrink-0 cursor-pointer transition ${
                selectedDomain === 'All'
                  ? 'bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407] font-medium'
                  : 'mv-glass-thin text-[var(--mv-ink-secondary)]'
              }`}
            >
              هر ۱۸ حوزه
            </button>
            {ACADEMY_DOMAINS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDomain(d)}
                className={`px-3.5 py-2 rounded-full text-xs whitespace-nowrap shrink-0 cursor-pointer transition ${
                  selectedDomain === d
                    ? 'bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407] font-medium'
                    : 'mv-glass-thin text-[var(--mv-ink-secondary)]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              {filteredArticles.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => {
                    setActiveArticleId(art.id);
                    setQuizChoice(null);
                  }}
                  className="w-full text-start cursor-pointer block"
                >
                  <GlassCard
                    holographic={activeArticle.id === art.id}
                    className="p-5 space-y-1.5"
                  >
                    <div className="text-xs text-[#1a5b92] dark:text-[#7cc6ee] font-medium">
                      {art.domain} · {faCount(art.readMinutes)} دقیقه مطالعه
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold">{art.title}</h2>
                    <p className="text-xs text-[var(--mv-ink-secondary)] line-clamp-2">
                      {art.summary}
                    </p>
                  </GlassCard>
                </button>
              ))}
            </div>

            <GlassCard className="lg:col-span-7 p-6 space-y-5">
              <div className="rounded-2xl overflow-hidden h-48">
                <SafeMediaImage
                  src={mvAsset('/src/assets/images/academy_mind_architecture_1796747813518.jpg')}
                  alt={activeArticle.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1">
                <div className="text-xs text-[#248763] dark:text-[#6cc4a1] font-medium">
                  {activeArticle.domain} · {activeArticle.authorName} ({activeArticle.authorCredential})
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold">{activeArticle.title}</h2>
              </div>

              <div className="space-y-3 text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                {activeArticle.body.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              <div className="pt-3 space-y-1">
                <div className="text-xs font-semibold">منابع علمی</div>
                {activeArticle.citations.map((c, idx) => (
                  <div key={idx} dir="ltr" className="text-xs text-[var(--mv-ink-secondary)] text-start">
                    {faNum(idx + 1)}. {c}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl p-4 bg-black/[0.04] dark:bg-white/[0.05] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1a5b92] dark:text-[#7cc6ee]">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>آزمون کوتاه دانش</span>
                </div>
                <p className="text-sm font-medium">{activeArticle.quizQuestion.prompt}</p>
                <div className="space-y-2">
                  {activeArticle.quizQuestion.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setQuizChoice(idx)}
                      aria-pressed={quizChoice === idx}
                      className={`w-full text-start px-3.5 py-2.5 rounded-2xl text-xs transition cursor-pointer ${
                        quizChoice === idx
                          ? idx === activeArticle.quizQuestion.correctIndex
                            ? 'bg-[#6cc4a1]/25 text-[var(--mv-ink-primary)]'
                            : 'bg-amber-500/20 text-[var(--mv-ink-primary)]'
                          : 'bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#7cc6ee]/15'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {quizChoice !== null && (
                  <p className="text-xs text-[var(--mv-ink-secondary)]">
                    {quizChoice === activeArticle.quizQuestion.correctIndex ? 'درست: ' : 'نکته: '}
                    {activeArticle.quizQuestion.explanation}
                  </p>
                )}
              </div>
            </GlassCard>
          </div>
        </div>
      )}

      {tab === 'companion' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <GlassCard className="lg:col-span-4 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />
              <span>حالت‌های همراه</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)]">
              راهنمای آموزشی روی همین دستگاه. اگر نشانه‌های درماندگی دیده شود، بی‌درنگ منابع بحران را باز می‌کند.
            </p>
            <div className="space-y-1.5">
              {(
                [
                  ['psychology', 'آموزش روان‌شناسی'],
                  ['learning', 'دستیار یادگیری'],
                  ['meditation', 'دستیار مراقبه'],
                  ['parenting', 'اطلاعات فرزندپروری'],
                  ['discovery', 'کشف هم‌مسیر'],
                  ['content', 'بازتاب محتوا'],
                  ['search', 'جست‌وجوی دانش'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAiMode(id)}
                  aria-pressed={aiMode === id}
                  className={`w-full text-start px-3.5 py-2.5 rounded-2xl text-xs font-medium cursor-pointer transition ${
                    aiMode === id
                      ? 'bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407]'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 text-[var(--mv-ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="lg:col-span-8 p-6 flex flex-col justify-between min-h-[460px] space-y-4">
            <div className="space-y-3 overflow-y-auto max-h-[340px] pe-1 mv-scroll-clean">
              {state.companionHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-3xl px-4 py-3 text-sm space-y-1.5 ${
                      msg.crisisTriggered
                        ? 'bg-rose-500/20'
                        : msg.sender === 'user'
                        ? 'bg-[#1a5b92]/18 dark:bg-[#7cc6ee]/20'
                        : 'bg-black/[0.04] dark:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-[11px] text-[var(--mv-ink-secondary)]">
                      {msg.sender === 'user'
                        ? currentUser.displayName
                        : `همراه هوشمند (${faCompanionMode(msg.mode)})`}
                    </div>
                    <p className="leading-relaxed">{msg.text}</p>
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="text-[11px] text-[#1a5b92] dark:text-[#7cc6ee]">
                        منابع: {msg.citations.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <GlassInput
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAskCompanion();
                }}
                placeholder="پرسش آموزشی‌تان را بنویسید (مثلاً «زمان‌بندی خواب چگونه کار می‌کند؟»)..."
                aria-label="پرسش از همراه آموزشی هوشمند"
              />
              <GlassButton size="sm" variant="primary" onClick={handleAskCompanion}>
                <Send className="w-3.5 h-3.5 rtl:-scale-x-100" aria-hidden="true" />
                بپرس
              </GlassButton>
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'experts' && (
        <div className="space-y-5">
          {bookingConfirm && (
            <GlassCard tier="thin" className="p-4 bg-[#6cc4a1]/15 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#6cc4a1]" />
                <span>{bookingConfirm}</span>
              </div>
              <button type="button" onClick={() => setBookingConfirm(null)} className="underline cursor-pointer">
                بستن
              </button>
            </GlassCard>
          )}

          <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
            فهرست زیر نمایشی است و رزرو فقط روی همین دستگاه ثبت می‌شود؛ برای درمان واقعی با متخصص دارای مجوز
            در حوزهٔ خودتان تماس بگیرید. MINDVERSE نه دفترچهٔ نوبت‌دهی کلینیک است و نه خدمات درمانی ارائه می‌دهد.
          </p>

          <div className="grid md:grid-cols-2 gap-5">
            {VERIFIED_EXPERTS.map((exp) => (
              <GlassCard key={exp.id} className="p-6 space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#248763] dark:text-[#6cc4a1] font-medium">
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{faSpecialty(exp.specialty)} تأییدشده</span>
                  </div>
                  <h2 className="text-base font-semibold mt-0.5">{exp.name}</h2>
                  <p dir="ltr" className="font-mono-tabular text-[11px] text-[var(--mv-ink-secondary)] text-start">
                    {exp.licenseCode} · {exp.jurisdiction}
                  </p>
                </div>

                <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">{exp.bio}</p>
                <div className="text-xs text-[var(--mv-ink-secondary)]">
                  زبان‌ها: {exp.languages.join(' · ')}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium">زمان‌های در دسترس</div>
                  <div className="flex flex-wrap gap-2">
                    {exp.nextSlots.map((slot) => (
                      <GlassButton
                        key={slot}
                        size="sm"
                        variant="secondary"
                        onClick={() => handleBookExpert(exp.id, exp.name, slot)}
                      >
                        رزرو {slot}
                      </GlassButton>
                    ))}
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>

          {state.bookings.length > 0 && (
            <GlassCard className="p-5 space-y-2">
              <h2 className="text-sm font-semibold">جلسه‌های درخواستی شما</h2>
              {state.bookings.map((b) => (
                <div key={b.id} className="text-xs flex items-center justify-between py-1.5">
                  <span>
                    <strong>{b.expertName}</strong> · {b.slotLabel} ({b.mode === 'Video Sanctuary' ? 'پناهگاه ویدیویی' : 'جلسهٔ صوتی'})
                  </span>
                  <span className="text-[#248763] dark:text-[#6cc4a1]">ثبت شد</span>
                </div>
              ))}
            </GlassCard>
          )}
        </div>
      )}

      {tab === 'events' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--mv-ink-secondary)]">
              گردهمایی‌های محلی از موقعیت تقریبی با رضایت استفاده می‌کنند و از حساب‌های زیر ۱۸ سال پنهان‌اند.
            </p>
            <GlassButton size="sm" variant="primary" onClick={() => setShowEventForm((v) => !v)}>
              میزبانی رویداد
            </GlassButton>
          </div>

          {showEventForm && (
            <GlassCard className="p-5 space-y-3">
              <h2 className="text-sm font-semibold">ساخت کارگاه یا گردهمایی آنلاین</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <GlassInput
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="عنوان رویداد"
                  aria-label="عنوان رویداد"
                />
                <GlassInput
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  placeholder="تاریخ و زمان"
                  aria-label="تاریخ و زمان رویداد"
                />
              </div>
              <GlassButton size="sm" variant="primary" onClick={handleCreateEvent}>
                انتشار رویداد
              </GlassButton>
            </GlassCard>
          )}

          <div className="grid md:grid-cols-3 gap-5">
            {state.events
              .filter((ev) => {
                if (
                  ev.mode === 'local_approx' &&
                  !canAppearInLocalDiscovery(currentUser.ageTier, currentUser.approxRegion ?? 'local')
                ) {
                  return false;
                }
                return canJoinClub(currentUser.ageTier, ev.ageTierMin);
              })
              .map((ev) => (
                <GlassCard key={ev.id} className="p-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-[#1a5b92] dark:text-[#7cc6ee]">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{faEventCategory(ev.category)} · {ev.startsAt}</span>
                    </div>
                    <h2 className="text-base font-semibold">{ev.title}</h2>
                    <p className="text-xs text-[var(--mv-ink-secondary)] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{ev.locationLabel} · میزبان: {ev.hostName}</span>
                    </p>
                    <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                      {ev.description}
                    </p>
                  </div>

                  <GlassButton
                    size="sm"
                    variant={ev.isRsvped ? 'secondary' : 'primary'}
                    className="w-full"
                    onClick={() =>
                      onUpdateState((prev) => ({
                        ...prev,
                        events: prev.events.map((item) =>
                          item.id === ev.id
                            ? {
                                ...item,
                                isRsvped: !item.isRsvped,
                                rsvpCount: item.isRsvped ? item.rsvpCount - 1 : item.rsvpCount + 1,
                              }
                            : item
                        ),
                      }))
                    }
                  >
                    {ev.isRsvped
                      ? `همراه شده‌اید (${faCount(ev.rsvpCount)})`
                      : `ثبت‌نام · ${faCount(ev.rsvpCount)} نفر`}
                  </GlassButton>
                </GlassCard>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
