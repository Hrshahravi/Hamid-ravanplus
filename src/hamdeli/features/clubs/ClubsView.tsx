import React, { useEffect, useMemo, useRef, useState } from 'react';
import { mvAsset } from '../../media';
import {
  ArrowRight,
  Calendar,
  Hash,
  Heart,
  Lock,
  Mic,
  MicOff,
  Plus,
  Send,
  Shield,
  Users,
  Video,
  VideoOff,
  Wind,
} from 'lucide-react';
import { faClubRole, faCount, faEventCategory, faNum } from '../../fa';
import { CLUB_CATEGORIES, canJoinClub, filterClubsByCategory, hasClubPermission } from '../../domain/rules';
import type { Club, MindverseAppState, SocialPost, UserPersona } from '../../domain/types';
import { runClubSpaceReveal } from '../../motion/motionEngine';
import { MorphingSurface } from '../../motion/MotionPrimitives';
import { SafeMediaImage } from '../../components/ds/GlassPrimitives';
import {
  GlassButton,
  GlassCard,
  GlassDrawer,
  GlassInput,
  GlassModal,
  GlassTab,
} from '../../components/ds/LiquidGlass';

export const ClubsView: React.FC<{
  state: MindverseAppState;
  currentUser: UserPersona;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
  onEnterMeditation: () => void;
}> = ({ state, currentUser, onUpdateState, onEnterMeditation }) => {
  // 3-Level Club Navigation State: Level 1 (discovery) -> Level 2 (home) -> Level 3 (space)
  const [selectedCategory, setSelectedCategory] = useState<string>('همه');
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [clubLevel, setClubLevel] = useState<'discovery' | 'home' | 'space'>('discovery');
  const [spaceTab, setSpaceTab] = useState<'feed' | 'rooms' | 'events'>('feed');

  // Level 3 Interactive Controls
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [channelInput, setChannelInput] = useState('');
  const [feedInput, setFeedInput] = useState('');
  const [audioMuted, setAudioMuted] = useState(true);
  const [videoCameraOn, setVideoCameraOn] = useState(false);
  const [stewardshipOpen, setStewardshipOpen] = useState(false);

  // Create Club Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubCategory, setNewClubCategory] = useState('ذهن‌آگاهی');
  const [newClubDesc, setNewClubDesc] = useState('');

  const levelContainerRef = useRef<HTMLDivElement | null>(null);

  const visibleClubs = useMemo(
    () => filterClubsByCategory(state.clubs, selectedCategory),
    [state.clubs, selectedCategory]
  );

  const activeClub = useMemo(
    () => state.clubs.find((c) => c.id === activeClubId) ?? null,
    [state.clubs, activeClubId]
  );

  const activeChannel = useMemo(
    () =>
      activeClub?.channels.find((ch) => ch.id === selectedChannelId) ??
      activeClub?.channels[0] ??
      null,
    [activeClub, selectedChannelId]
  );

  useEffect(() => {
    if (clubLevel !== 'discovery') {
      return runClubSpaceReveal(levelContainerRef.current, '.mv-club-reveal', state.calmMode);
    }
  }, [clubLevel, activeClubId, spaceTab, state.calmMode]);

  const handleOpenClubHome = (club: Club) => {
    setActiveClubId(club.id);
    setSelectedChannelId(club.channels[0]?.id ?? '');
    setClubLevel('home');
  };

  const handleToggleJoin = (club: Club) => {
    if (!club.joined && !canJoinClub(currentUser.ageTier, club.minAgeTier)) return;
    onUpdateState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === club.id
          ? {
              ...c,
              joined: !c.joined,
              myRole: !c.joined ? 'member' : 'guest',
              memberCount: !c.joined ? c.memberCount + 1 : Math.max(0, c.memberCount - 1),
            }
          : c
      ),
    }));
  };

  const handlePublishClubPost = () => {
    if (!activeClub || !feedInput.trim()) return;
    if (!hasClubPermission(activeClub.myRole, 'post')) return;
    const post: SocialPost = {
      id: `cfp-${Date.now()}`,
      authorId: currentUser.id,
      authorName: currentUser.displayName,
      authorHandle: currentUser.handle,
      authorRole: currentUser.role,
      postType: 'text',
      visibility: 'public',
      body: feedInput.trim(),
      tags: [activeClub.category ?? 'انجمن'],
      reactions: { heart: 1, empathy: 0, insightful: 0 },
      comments: [],
      createdAt: 'همین حالا',
    };
    onUpdateState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === activeClub.id ? { ...c, feedPosts: [post, ...(c.feedPosts ?? [])] } : c
      ),
    }));
    setFeedInput('');
  };

  const handleSendRoomMessage = () => {
    if (!activeClub || !activeChannel || !channelInput.trim()) return;
    if (!hasClubPermission(activeClub.myRole, 'post')) return;
    onUpdateState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === activeClub.id
          ? {
              ...c,
              channels: c.channels.map((ch) =>
                ch.id === activeChannel.id
                  ? {
                      ...ch,
                      messages: [
                        ...ch.messages,
                        {
                          id: `cm-${Date.now()}`,
                          authorName: currentUser.displayName,
                          authorRole: c.myRole,
                          body: channelInput.trim(),
                          createdAt: 'همین حالا',
                        },
                      ],
                    }
                  : ch
              ),
            }
          : c
      ),
    }));
    setChannelInput('');
  };

  const handleCreateClub = () => {
    if (!newClubName.trim()) return;
    const clubId = `club-${Date.now()}`;
    const chId = `ch-${Date.now()}`;
    const created: Club = {
      id: clubId,
      slug: `club-${Date.now()}`,
      name: newClubName.trim(),
      category: newClubCategory,
      coverImageUrl: mvAsset('/src/assets/images/club_evening_sanctuary_1796748960373.jpg'),
      accentColor: '#7cc6ee',
      description: newClubDesc.trim() || 'فضای آرام جامعه برای بازتاب مهربانانه.',
      visibility: 'public',
      minAgeTier: currentUser.ageTier,
      memberCount: 1,
      joined: true,
      myRole: 'owner',
      topics: [newClubCategory, 'سلامت'],
      feedPosts: [],
      channels: [
        {
          id: chId,
          name: 'حلقهٔ خوش‌آمد',
          kind: 'text',
          description: 'بازتاب‌های آغازین و نیت‌های مشترک.',
          messages: [],
        },
        {
          id: `${chId}-audio`,
          name: 'اتاق صوتی آرام',
          kind: 'audio',
          description: 'حلقهٔ صوتی آرام محیطی.',
          activeParticipants: 1,
          messages: [],
        },
      ],
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actor: currentUser.displayName,
          action: 'ساخت انجمن',
          detail: `${newClubName.trim()} ساخته شد`,
          createdAt: 'همین حالا',
        },
      ],
    };
    onUpdateState((prev) => ({ ...prev, clubs: [created, ...prev.clubs] }));
    setCreateOpen(false);
    setNewClubName('');
    setNewClubDesc('');
    handleOpenClubHome(created);
  };

  // =========================================================================
  // LEVEL 2 & LEVEL 3 — EXPANDED CLUB HOME OR CLUB SPACE
  // =========================================================================
  if (activeClub && (clubLevel === 'home' || clubLevel === 'space')) {
    const eligible = canJoinClub(currentUser.ageTier, activeClub.minAgeTier);
    const upcomingEvent = state.events[0];

    return (
      <div
        ref={levelContainerRef}
        className="space-y-6"
        data-testid={`club-level-${clubLevel}`}
      >
        {/* Shared-element Expanding Club Hero */}
        <MorphingSurface
          layoutId={state.calmMode ? undefined : `club-hero-${activeClub.id}`}
          className="relative rounded-[2rem] overflow-hidden min-h-[240px] md:min-h-[290px] flex flex-col justify-between"
        >
          <SafeMediaImage
            src={activeClub.coverImageUrl}
            alt={activeClub.name}
            className="absolute inset-0 w-full h-full object-cover"
            fallbackLabel={activeClub.name}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#030407]/95 via-[#030407]/55 to-[#030407]/35" />

          <div className="relative z-10 p-5 sm:p-7 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (clubLevel === 'space') {
                  setClubLevel('home');
                } else {
                  setClubLevel('discovery');
                  setActiveClubId(null);
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium text-[#f4f7fb] bg-black/45 hover:bg-black/65 transition cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              {clubLevel === 'space' ? 'خانهٔ انجمن' : 'همهٔ انجمن‌ها'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStewardshipOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[#f4f7fb] bg-black/45 hover:bg-black/65 transition cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#e9b86b]" />
                سرپرستی
              </button>

              <button
                type="button"
                disabled={!activeClub.joined && !eligible}
                onClick={() => handleToggleJoin(activeClub)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                  activeClub.joined
                    ? 'bg-white/15 text-white hover:bg-white/25'
                    : 'bg-[#d6f1ff] text-[#030407] hover:bg-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {!eligible ? 'محدود به ۱۸+' : activeClub.joined ? 'عضو هستید' : 'عضویت در انجمن'}
              </button>
            </div>
          </div>

          <div className="relative z-10 p-5 sm:p-7 text-[#f4f7fb] flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs text-[#7cc6ee]">
                {activeClub.category ?? 'انجمن'} · {faCount(activeClub.memberCount)} عضو · نقش: {faClubRole(activeClub.myRole)}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight">
                {activeClub.name}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                {activeClub.description}
              </p>
            </div>

            {clubLevel === 'home' && (
              <GlassButton
                variant="primary"
                size="lg"
                onClick={() => setClubLevel('space')}
                className="shrink-0"
              >
                ورود به فضای انجمن
                <ArrowRight className="w-4 h-4 rtl:-scale-x-100" />
              </GlassButton>
            )}
          </div>
        </MorphingSurface>

        {/* LEVEL 2: CLUB HOME IDENTITY */}
        {clubLevel === 'home' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <GlassCard className="mv-club-reveal lg:col-span-7 p-6 space-y-4">
              <div className="text-xs text-[var(--mv-ink-secondary)]">بازتاب ویژه</div>
              {(activeClub.feedPosts ?? []).length > 0 ? (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">
                    {activeClub.feedPosts![0].authorName} ·{' '}
                    <span className="font-normal text-[var(--mv-ink-secondary)]">
                      {activeClub.feedPosts![0].createdAt}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base leading-relaxed">
                    {activeClub.feedPosts![0].body}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[var(--mv-ink-secondary)]">
                  برای شروع گفت‌وگو یا پیوستن به اتاق صوتی، وارد فضای انجمن شوید.
                </p>
              )}
              <GlassButton size="sm" variant="secondary" onClick={() => setClubLevel('space')}>
                باز کردن فید و اتاق‌های زنده
              </GlassButton>
            </GlassCard>

            <GlassCard className="mv-club-reveal lg:col-span-5 p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#6cc4a1]">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>گردهمایی بعدی · {upcomingEvent?.startsAt}</span>
              </div>
              <h2 className="font-display text-lg font-semibold">
                {upcomingEvent?.title ?? 'حلقهٔ هفتگی تمرین آرام'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                {upcomingEvent?.description ?? 'تنفس آزاد و ثبت حال مشترک.'}
              </p>
              <GlassButton
                size="sm"
                variant="primary"
                onClick={() => {
                  setSpaceTab('events');
                  setClubLevel('space');
                }}
              >
                دیدن رویدادهای انجمن
              </GlassButton>
            </GlassCard>
          </div>
        )}

        {/* LEVEL 3: CLUB SPACE (FEED · ROOMS · EVENTS) */}
        {clubLevel === 'space' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <GlassTab
                layoutId="club-space-tab"
                value={spaceTab}
                onChange={setSpaceTab}
                items={[
                  { id: 'feed', label: 'فید' },
                  { id: 'rooms', label: 'اتاق‌ها', count: activeClub.channels.length },
                  { id: 'events', label: 'رویدادها' },
                ]}
              />

              <GlassButton size="sm" variant="secondary" onClick={onEnterMeditation}>
                <Wind className="w-3.5 h-3.5 text-[#6cc4a1]" />
                مراقبهٔ گروهی سه‌بعدی
              </GlassButton>
            </div>

            {/* TAB 1: FEED */}
            {spaceTab === 'feed' && (
              <div className="mv-club-reveal max-w-3xl space-y-5">
                <GlassCard className="p-5 space-y-3">
                  <textarea
                    rows={2}
                    value={feedInput}
                    disabled={!hasClubPermission(activeClub.myRole, 'post')}
                    onChange={(e) => setFeedInput(e.target.value)}
                    placeholder={
                      hasClubPermission(activeClub.myRole, 'post')
                        ? `بازتابی با اعضای ${activeClub.name} به اشتراک بگذارید...`
                        : 'برای نوشتن بازتاب، عضو این انجمن شوید'
                    }
                    aria-label="اشتراک بازتاب در فید انجمن"
                    className="w-full rounded-2xl p-3 text-sm bg-black/[0.04] dark:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#7cc6ee]/50 disabled:opacity-50"
                  />
                  <div className="flex justify-end">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      disabled={!hasClubPermission(activeClub.myRole, 'post') || !feedInput.trim()}
                      onClick={handlePublishClubPost}
                    >
                      <Send className="w-3.5 h-3.5 rtl:-scale-x-100" />
                      ثبت بازتاب
                    </GlassButton>
                  </div>
                </GlassCard>

                {(activeClub.feedPosts ?? []).length === 0 ? (
                  <GlassCard className="p-8 text-center text-sm text-[var(--mv-ink-secondary)]">
                    هنوز بازتابی ثبت نشده. اولین نفر باشید که مهربانانه به اشتراک می‌گذارد.
                  </GlassCard>
                ) : (
                  (activeClub.feedPosts ?? []).map((p) => (
                    <GlassCard key={p.id} className="p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs text-[var(--mv-ink-secondary)]">
                        <span className="font-semibold text-[var(--mv-ink-primary)]">{p.authorName}</span>
                        <span>{p.createdAt}</span>
                      </div>
                      <p className="text-sm leading-relaxed">{p.body}</p>
                      <button
                        type="button"
                        aria-label={`گرمای دل برای بازتاب ${p.authorName}`}
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            clubs: prev.clubs.map((c) =>
                              c.id === activeClub.id
                                ? {
                                    ...c,
                                    feedPosts: (c.feedPosts ?? []).map((fp) =>
                                      fp.id === p.id
                                        ? {
                                            ...fp,
                                            reactions: { ...fp.reactions, heart: fp.reactions.heart + 1 },
                                          }
                                        : fp
                                    ),
                                  }
                                : c
                            ),
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--mv-ink-secondary)] hover:text-[#7cc6ee] cursor-pointer"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">{faCount(p.reactions.heart)}</span>
                        <span>گرمای دل</span>
                      </button>
                    </GlassCard>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: ROOMS (Text · Audio · Video) */}
            {spaceTab === 'rooms' && (
              <div className="mv-club-reveal grid lg:grid-cols-12 gap-5 items-stretch">
                <GlassCard className="lg:col-span-4 p-4 space-y-2">
                  <div className="text-xs font-semibold text-[var(--mv-ink-secondary)] px-2 pb-1">
                    فضاهای فعال
                  </div>
                  {activeClub.channels.map((ch) => {
                    const selected = activeChannel?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedChannelId(ch.id)}
                        aria-pressed={selected}
                        className={`w-full text-start p-3 rounded-2xl transition flex items-center justify-between gap-2 cursor-pointer ${
                          selected
                            ? 'bg-[#7cc6ee]/20 text-[var(--mv-ink-primary)]'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--mv-ink-secondary)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-medium truncate">
                          {ch.kind === 'audio' ? (
                            <Mic className="w-3.5 h-3.5 text-[#6cc4a1] shrink-0" />
                          ) : ch.kind === 'video' ? (
                            <Video className="w-3.5 h-3.5 text-[#e9b86b] shrink-0" />
                          ) : (
                            <Hash className="w-3.5 h-3.5 text-[#7cc6ee] shrink-0" />
                          )}
                          <span className="truncate">{ch.name}</span>
                        </span>
                        {ch.activeParticipants && (
                          <span className="font-mono-tabular text-[11px] text-[#6cc4a1] shrink-0">
                            {faCount(ch.activeParticipants)} نفر زنده
                          </span>
                        )}
                      </button>
                    );
                  })}
                </GlassCard>

                <GlassCard className="lg:col-span-8 p-5 flex flex-col justify-between min-h-[380px] space-y-4">
                  {activeChannel && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-base font-semibold">{activeChannel.name}</h2>
                          <p className="text-xs text-[var(--mv-ink-secondary)]">
                            {activeChannel.description}
                          </p>
                        </div>

                        {activeChannel.kind === 'audio' && (
                          <GlassButton
                            size="sm"
                            variant={audioMuted ? 'secondary' : 'primary'}
                            aria-pressed={!audioMuted}
                            onClick={() => setAudioMuted((v) => !v)}
                          >
                            {audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                            {audioMuted ? 'میکروفون خاموش' : 'میکروفون روشن (نمایشی)'}
                          </GlassButton>
                        )}

                        {activeChannel.kind === 'video' && (
                          <GlassButton
                            size="sm"
                            variant={videoCameraOn ? 'primary' : 'secondary'}
                            aria-pressed={videoCameraOn}
                            onClick={() => setVideoCameraOn((v) => !v)}
                          >
                            {videoCameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                            {videoCameraOn ? 'دوربین فعال (نمایشی)' : 'دوربین خاموش'}
                          </GlassButton>
                        )}
                      </div>

                      {activeChannel.kind === 'video' && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-2">
                          {['دکتر مینا رحیمی', 'دنیل اوکافور', currentUser.displayName].map((person, i) => (
                            <div
                              key={person}
                              className="rounded-2xl p-4 bg-black/15 dark:bg-white/[0.05] flex flex-col items-center justify-center gap-2 min-h-[110px] text-xs"
                            >
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#d6f1ff] to-[#7cc6ee] text-[#030407] flex items-center justify-center font-semibold">
                                {person[0]}
                              </div>
                              <span className="font-medium truncate max-w-full">{person}</span>
                              <span className="text-[11px] text-[var(--mv-ink-secondary)]">
                                {i === 2 && videoCameraOn ? 'پیش‌نمایش دوربین روشن' : 'در حال شنیدن آرام'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[250px] mv-scroll-clean">
                        {activeChannel.messages.length === 0 ? (
                          <p className="text-xs text-[var(--mv-ink-secondary)] py-6 text-center">
                            اتاق باز است. یادداشتی آرام پایین به اشتراک بگذارید.
                          </p>
                        ) : (
                          activeChannel.messages.map((m) => (
                            <div
                              key={m.id}
                              className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-1"
                            >
                              <div className="text-xs text-[var(--mv-ink-secondary)]">
                                <strong className="text-[var(--mv-ink-primary)]">{m.authorName}</strong> ·{' '}
                                {faClubRole(m.authorRole)} · {m.createdAt}
                              </div>
                              <p className="text-sm">{m.body}</p>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <GlassInput
                          value={channelInput}
                          disabled={!hasClubPermission(activeClub.myRole, 'post')}
                          onChange={(e) => setChannelInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSendRoomMessage();
                          }}
                          placeholder={
                            hasClubPermission(activeClub.myRole, 'post')
                              ? `پیام در ${activeChannel.name}...`
                              : 'برای ارسال پیام عضو انجمن شوید'
                          }
                          aria-label="ورودی پیام اتاق"
                        />
                        <GlassButton
                          size="sm"
                          variant="primary"
                          aria-label="ارسال پیام اتاق"
                          disabled={!hasClubPermission(activeClub.myRole, 'post')}
                          onClick={handleSendRoomMessage}
                        >
                          <Send className="w-3.5 h-3.5 rtl:-scale-x-100" />
                        </GlassButton>
                      </div>
                    </>
                  )}
                </GlassCard>
              </div>
            )}

            {/* TAB 3: EVENTS */}
            {spaceTab === 'events' && (
              <div className="mv-club-reveal grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {state.events.map((ev) => (
                  <GlassCard key={ev.id} className="p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs text-[#2b7cb8] dark:text-[#7cc6ee]">
                        {faEventCategory(ev.category)} · {ev.startsAt}
                      </div>
                      <h3 className="font-semibold text-base">{ev.title}</h3>
                      <p className="text-xs text-[var(--mv-ink-secondary)] leading-relaxed">
                        {ev.description}
                      </p>
                    </div>
                    <GlassButton
                      size="sm"
                      variant={ev.isRsvped ? 'secondary' : 'primary'}
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          events: prev.events.map((x) =>
                            x.id === ev.id
                              ? {
                                  ...x,
                                  isRsvped: !x.isRsvped,
                                  rsvpCount: x.isRsvped ? x.rsvpCount - 1 : x.rsvpCount + 1,
                                }
                              : x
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
            )}
          </div>
        )}

        {/* Secondary Stewardship & Audit Drawer (keeps governance clean) */}
        <GlassDrawer
          open={stewardshipOpen}
          onClose={() => setStewardshipOpen(false)}
          title={`${activeClub.name} · سرپرستی`}
        >
          <div className="space-y-5 text-xs">
            <div className="p-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-1.5">
              <div>
                <strong>نقش شما:</strong> {faClubRole(activeClub.myRole)}
              </div>
              <div className="text-[var(--mv-ink-secondary)]">
                امکان نوشتن: {hasClubPermission(activeClub.myRole, 'post') ? 'مجاز' : 'نیاز به عضویت'} ·
                نظارت: {hasClubPermission(activeClub.myRole, 'moderate') ? 'فعال' : 'ناظر یا بلندپایه'}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-sm">تاریخچهٔ تازهٔ سرپرستی</div>
              {activeClub.auditLogs.length === 0 ? (
                <p className="text-[var(--mv-ink-secondary)]">رویداد سرپرستی تازه‌ای نیست.</p>
              ) : (
                activeClub.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-0.5"
                  >
                    <div className="font-medium">
                      {log.action} · {log.createdAt}
                    </div>
                    <div className="text-[var(--mv-ink-secondary)]">
                      {log.detail} ({log.actor})
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </GlassDrawer>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1 — CATEGORY & COVER DISCOVERY
  // =========================================================================
  return (
    <div className="space-y-8" data-testid="club-level-discovery">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--mv-ink-secondary)]">انجمن‌ها و جوامع</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            حلقهٔ آرام خود را پیدا کنید
          </h1>
        </div>
        <GlassButton size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          ساخت انجمن
        </GlassButton>
      </div>

      {/* 10 Wellness Categories Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mv-scroll-clean">
        {CLUB_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407]'
                  : 'mv-glass-thin text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Editorial Full-Cover Discovery Cards */}
      <div className="grid md:grid-cols-2 gap-6">
        {visibleClubs.map((club) => {
          const eligible = canJoinClub(currentUser.ageTier, club.minAgeTier);
          return (
            <MorphingSurface
              key={club.id}
              layoutId={state.calmMode ? undefined : `club-hero-${club.id}`}
            >
              <GlassCard
                tilt={!state.calmMode}
                calmMode={state.calmMode}
                className="overflow-hidden p-0 min-h-[290px] relative flex flex-col justify-end group"
              >
                <SafeMediaImage
                  src={club.coverImageUrl}
                  alt={club.name}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  fallbackLabel={club.name}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#030407]/95 via-[#030407]/45 to-[#030407]/15" />

                <div className="relative z-10 p-6 sm:p-7 text-[#f4f7fb] space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#d6f1ff]/80">
                    <span>
                      {club.category ?? 'انجمن'} · {faCount(club.memberCount)} عضو
                    </span>
                    {!eligible && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Lock className="w-3 h-3" />
                        ۱۸+
                      </span>
                    )}
                  </div>

                  <h2 className="font-display text-2xl font-semibold tracking-tight">
                    {club.name}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2">
                    {club.description}
                  </p>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenClubHome(club)}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#d6f1ff] hover:underline cursor-pointer"
                    >
                      دیدن انجمن
                      <ArrowRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                    </button>

                    <span className="text-xs text-slate-300">
                      {club.joined ? 'عضو هستید' : club.topics.slice(0, 2).join(' · ')}
                    </span>
                  </div>
                </div>
              </GlassCard>
            </MorphingSurface>
          );
        })}
      </div>

      {/* Create Club Modal */}
      <GlassModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="ساخت انجمن جامعه"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-club-name" className="text-xs font-medium">
              نام انجمن
            </label>
            <GlassInput
              id="new-club-name"
              value={newClubName}
              onChange={(e) => setNewClubName(e.target.value)}
              placeholder="مثلاً پیاده‌روان آرام صبحگاهی"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-club-cat" className="text-xs font-medium">
              دسته‌بندی
            </label>
            <select
              id="new-club-cat"
              value={newClubCategory}
              onChange={(e) => setNewClubCategory(e.target.value)}
              className="w-full rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-[#0c1424]"
            >
              {CLUB_CATEGORIES.filter((c) => c !== 'همه').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-club-desc" className="text-xs font-medium">
              هدف
            </label>
            <GlassInput
              id="new-club-desc"
              value={newClubDesc}
              onChange={(e) => setNewClubDesc(e.target.value)}
              placeholder="توضیح کوتاه این فضای آرام"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <GlassButton size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
              لغو
            </GlassButton>
            <GlassButton size="sm" variant="primary" onClick={handleCreateClub}>
              ساخت انجمن
            </GlassButton>
          </div>
        </div>
      </GlassModal>
    </div>
  );
};
