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
  const [newEventDate, setNewEventDate] = useState('Next Tue · 7:00 PM');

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
          createdAt: 'Just now',
        },
        {
          id: `ai-c-${Date.now() + 1}`,
          sender: 'companion',
          mode: aiMode,
          text: reply.text,
          citations: reply.citations,
          crisisTriggered: reply.crisisTriggered,
          createdAt: 'Just now',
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
          createdAt: 'Just now',
        },
        ...prev.bookings,
      ],
    }));
    setBookingConfirm(`Session requested with ${expertName} (${slotLabel}).`);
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
          locationLabel: 'Online Sanctuary Room',
          startsAt: newEventDate,
          hostName: currentUser.displayName,
          ageTierMin: currentUser.ageTier,
          rsvpCount: 1,
          isRsvped: true,
          description: 'Community-hosted mindfulness and psychology learning workshop.',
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
          <p className="text-xs text-[var(--mv-ink-secondary)]">Academy, Care &amp; Gatherings</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Evidence-based learning &amp; guidance
          </h1>
        </div>

        <GlassTab
          layoutId="academy-care-tab"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'academy', label: 'Academy (18)' },
            { id: 'companion', label: 'AI Companion' },
            { id: 'experts', label: 'Experts' },
            { id: 'events', label: 'Events' },
          ]}
        />
      </div>

      {/* Persistent Non-Diagnostic Educational Notice */}
      <GlassCard tier="thin" className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--mv-ink-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[#e9b86b] shrink-0" aria-hidden="true" />
          <span>
            Educational information only—MINDVERSE articles and the AI Companion do not diagnose conditions or prescribe treatment.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenCrisis}
          className="text-rose-500 dark:text-rose-300 font-medium hover:underline cursor-pointer"
        >
          Crisis Resources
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
              All 18 Domains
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
                  className="w-full text-left cursor-pointer block"
                >
                  <GlassCard
                    holographic={activeArticle.id === art.id}
                    className="p-5 space-y-1.5"
                  >
                    <div className="text-xs text-[#1a5b92] dark:text-[#7cc6ee] font-medium">
                      {art.domain} · {art.readMinutes} min read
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
                <div className="text-xs font-semibold">Scientific References</div>
                {activeArticle.citations.map((c, idx) => (
                  <div key={idx} className="text-xs text-[var(--mv-ink-secondary)]">
                    {idx + 1}. {c}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl p-4 bg-black/[0.04] dark:bg-white/[0.05] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1a5b92] dark:text-[#7cc6ee]">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quick Knowledge Check</span>
                </div>
                <p className="text-sm font-medium">{activeArticle.quizQuestion.prompt}</p>
                <div className="space-y-2">
                  {activeArticle.quizQuestion.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setQuizChoice(idx)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs transition cursor-pointer ${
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
                    {quizChoice === activeArticle.quizQuestion.correctIndex ? 'Correct: ' : 'Note: '}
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
              <span>Companion Modes</span>
            </div>
            <p className="text-xs text-[var(--mv-ink-secondary)]">
              On-device educational guide. Automatically opens immediate crisis resources if distress signals appear.
            </p>
            <div className="space-y-1.5">
              {(
                [
                  ['psychology', 'Psychology Education'],
                  ['learning', 'Learning Assistant'],
                  ['meditation', 'Meditation Assistant'],
                  ['parenting', 'Parenting Information'],
                  ['discovery', 'Social Discovery'],
                  ['content', 'Content Reflection'],
                  ['search', 'Knowledge Search'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAiMode(id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs font-medium cursor-pointer transition ${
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
            <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1 mv-scroll-clean">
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
                      {msg.sender === 'user' ? currentUser.displayName : `AI Companion (${msg.mode})`}
                    </div>
                    <p className="leading-relaxed">{msg.text}</p>
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="text-[11px] text-[#1a5b92] dark:text-[#7cc6ee]">
                        Sources: {msg.citations.join(' · ')}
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
                placeholder="Ask an educational question (e.g. 'How does sleep timing work?')..."
                aria-label="Ask AI Educational Companion"
              />
              <GlassButton size="sm" variant="primary" onClick={handleAskCompanion}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Ask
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
                Dismiss
              </button>
            </GlassCard>
          )}

          <div className="grid md:grid-cols-2 gap-5">
            {VERIFIED_EXPERTS.map((exp) => (
              <GlassCard key={exp.id} className="p-6 space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#248763] dark:text-[#6cc4a1] font-medium">
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified {exp.specialty}</span>
                  </div>
                  <h2 className="text-base font-semibold mt-0.5">{exp.name}</h2>
                  <p className="font-mono-tabular text-[11px] text-[var(--mv-ink-secondary)]">
                    {exp.licenseCode} · {exp.jurisdiction}
                  </p>
                </div>

                <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">{exp.bio}</p>
                <div className="text-xs text-[var(--mv-ink-secondary)]">
                  Languages: {exp.languages.join(' · ')}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium">Available Slots</div>
                  <div className="flex flex-wrap gap-2">
                    {exp.nextSlots.map((slot) => (
                      <GlassButton
                        key={slot}
                        size="sm"
                        variant="secondary"
                        onClick={() => handleBookExpert(exp.id, exp.name, slot)}
                      >
                        Book {slot}
                      </GlassButton>
                    ))}
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>

          {state.bookings.length > 0 && (
            <GlassCard className="p-5 space-y-2">
              <h2 className="text-sm font-semibold">Your Requested Sessions</h2>
              {state.bookings.map((b) => (
                <div key={b.id} className="text-xs flex items-center justify-between py-1.5">
                  <span>
                    <strong>{b.expertName}</strong> · {b.slotLabel} ({b.mode})
                  </span>
                  <span className="text-[#248763] dark:text-[#6cc4a1]">Confirmed</span>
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
              Local gatherings use consent-based approximate location and are hidden from minor accounts.
            </p>
            <GlassButton size="sm" variant="primary" onClick={() => setShowEventForm((v) => !v)}>
              Host Event
            </GlassButton>
          </div>

          {showEventForm && (
            <GlassCard className="p-5 space-y-3">
              <h2 className="text-sm font-semibold">Create Online Workshop or Gathering</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <GlassInput
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Event title"
                />
                <GlassInput
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  placeholder="Date & time"
                />
              </div>
              <GlassButton size="sm" variant="primary" onClick={handleCreateEvent}>
                Publish Event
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
                      <span>{ev.category} · {ev.startsAt}</span>
                    </div>
                    <h2 className="text-base font-semibold">{ev.title}</h2>
                    <p className="text-xs text-[var(--mv-ink-secondary)] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{ev.locationLabel} · Host: {ev.hostName}</span>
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
                    {ev.isRsvped ? `Going (${ev.rsvpCount})` : `RSVP · ${ev.rsvpCount} going`}
                  </GlassButton>
                </GlassCard>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
