import React, { useEffect, useMemo, useRef, useState } from 'react';
import { mvAsset } from '../../media';
import {
  ArrowLeft,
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
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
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
  const [newClubCategory, setNewClubCategory] = useState('Mindfulness');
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
      tags: [activeClub.category ?? 'Community'],
      reactions: { heart: 1, empathy: 0, insightful: 0 },
      comments: [],
      createdAt: 'Just now',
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
                          createdAt: 'Just now',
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
      slug: newClubName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: newClubName.trim(),
      category: newClubCategory,
      coverImageUrl: mvAsset('/src/assets/images/club_evening_sanctuary_1796748960373.jpg'),
      accentColor: '#7cc6ee',
      description: newClubDesc.trim() || 'Thoughtful community space for gentle reflection.',
      visibility: 'public',
      minAgeTier: currentUser.ageTier,
      memberCount: 1,
      joined: true,
      myRole: 'owner',
      topics: [newClubCategory, 'Wellness'],
      feedPosts: [],
      channels: [
        {
          id: chId,
          name: 'welcome-circle',
          kind: 'text',
          description: 'Opening reflections and shared intentions.',
          messages: [],
        },
        {
          id: `${chId}-audio`,
          name: 'Quiet Voice Lounge',
          kind: 'audio',
          description: 'Gentle ambient audio circle.',
          activeParticipants: 1,
          messages: [],
        },
      ],
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actor: currentUser.displayName,
          action: 'Created Club',
          detail: `Initialized ${newClubName.trim()}`,
          createdAt: 'Just now',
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
              <ArrowLeft className="w-3.5 h-3.5" />
              {clubLevel === 'space' ? 'Club Home' : 'All Clubs'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStewardshipOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[#f4f7fb] bg-black/45 hover:bg-black/65 transition cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#e9b86b]" />
                Stewardship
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
                {!eligible ? '18+ Restricted' : activeClub.joined ? 'Joined' : 'Join Club'}
              </button>
            </div>
          </div>

          <div className="relative z-10 p-5 sm:p-7 text-[#f4f7fb] flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs text-[#7cc6ee]">
                {activeClub.category ?? 'Community'} · {activeClub.memberCount} members · Role: {activeClub.myRole}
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
                Enter Club Space
                <ArrowRight className="w-4 h-4" />
              </GlassButton>
            )}
          </div>
        </MorphingSurface>

        {/* LEVEL 2: CLUB HOME IDENTITY */}
        {clubLevel === 'home' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <GlassCard className="mv-club-reveal lg:col-span-7 p-6 space-y-4">
              <div className="text-xs text-[var(--mv-ink-secondary)]">Featured Reflection</div>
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
                  Enter the Club Space to start the conversation or join an audio lounge.
                </p>
              )}
              <GlassButton size="sm" variant="secondary" onClick={() => setClubLevel('space')}>
                Open Feed &amp; Live Rooms
              </GlassButton>
            </GlassCard>

            <GlassCard className="mv-club-reveal lg:col-span-5 p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#6cc4a1]">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Next Gathering · {upcomingEvent?.startsAt}</span>
              </div>
              <h2 className="font-display text-lg font-semibold">
                {upcomingEvent?.title ?? 'Weekly Calm Practice Circle'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                {upcomingEvent?.description ?? 'Open breathing and shared check-in.'}
              </p>
              <GlassButton
                size="sm"
                variant="primary"
                onClick={() => {
                  setSpaceTab('events');
                  setClubLevel('space');
                }}
              >
                View Club Events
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
                  { id: 'feed', label: 'Feed' },
                  { id: 'rooms', label: 'Rooms', count: activeClub.channels.length },
                  { id: 'events', label: 'Events' },
                ]}
              />

              <GlassButton size="sm" variant="secondary" onClick={onEnterMeditation}>
                <Wind className="w-3.5 h-3.5 text-[#6cc4a1]" />
                Group 3D Breath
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
                        ? `Share a reflection with ${activeClub.name}...`
                        : 'Join this club to contribute reflections'
                    }
                    aria-label="Share reflection in club feed"
                    className="w-full rounded-2xl p-3 text-sm bg-black/[0.04] dark:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#7cc6ee]/50 disabled:opacity-50"
                  />
                  <div className="flex justify-end">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      disabled={!hasClubPermission(activeClub.myRole, 'post') || !feedInput.trim()}
                      onClick={handlePublishClubPost}
                    >
                      <Send className="w-3.5 h-3.5" />
                      Post Reflection
                    </GlassButton>
                  </div>
                </GlassCard>

                {(activeClub.feedPosts ?? []).length === 0 ? (
                  <GlassCard className="p-8 text-center text-sm text-[var(--mv-ink-secondary)]">
                    No reflections posted yet. Be the first to share gently.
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
                        <span className="font-mono-tabular">{p.reactions.heart}</span>
                        <span>Warmth</span>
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
                    Active Spaces
                  </div>
                  {activeClub.channels.map((ch) => {
                    const selected = activeChannel?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedChannelId(ch.id)}
                        className={`w-full text-left p-3 rounded-2xl transition flex items-center justify-between gap-2 cursor-pointer ${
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
                            {ch.activeParticipants} live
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
                            onClick={() => setAudioMuted((v) => !v)}
                          >
                            {audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                            {audioMuted ? 'Mic Muted' : 'Speaking Gently'}
                          </GlassButton>
                        )}

                        {activeChannel.kind === 'video' && (
                          <GlassButton
                            size="sm"
                            variant={videoCameraOn ? 'primary' : 'secondary'}
                            onClick={() => setVideoCameraOn((v) => !v)}
                          >
                            {videoCameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                            {videoCameraOn ? 'Camera Active' : 'Camera Off'}
                          </GlassButton>
                        )}
                      </div>

                      {activeChannel.kind === 'video' && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-2">
                          {['Dr. Mina Rahimi', 'Daniel Okafor', currentUser.displayName].map((person, i) => (
                            <div
                              key={person}
                              className="rounded-2xl p-4 bg-black/15 dark:bg-white/[0.05] flex flex-col items-center justify-center gap-2 min-h-[110px] text-xs"
                            >
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#d6f1ff] to-[#7cc6ee] text-[#030407] flex items-center justify-center font-semibold">
                                {person[0]}
                              </div>
                              <span className="font-medium truncate max-w-full">{person}</span>
                              <span className="text-[11px] text-[var(--mv-ink-secondary)]">
                                {i === 2 && videoCameraOn ? 'Camera preview on' : 'Listening softly'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[250px] mv-scroll-clean">
                        {activeChannel.messages.length === 0 ? (
                          <p className="text-xs text-[var(--mv-ink-secondary)] py-6 text-center">
                            Room open. Share a quiet note below.
                          </p>
                        ) : (
                          activeChannel.messages.map((m) => (
                            <div
                              key={m.id}
                              className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-1"
                            >
                              <div className="text-xs text-[var(--mv-ink-secondary)]">
                                <strong className="text-[var(--mv-ink-primary)]">{m.authorName}</strong> ·{' '}
                                {m.authorRole} · {m.createdAt}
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
                              ? `Message ${activeChannel.name}...`
                              : 'Join club to send messages'
                          }
                          aria-label="Room message input"
                        />
                        <GlassButton
                          size="sm"
                          variant="primary"
                          disabled={!hasClubPermission(activeClub.myRole, 'post')}
                          onClick={handleSendRoomMessage}
                        >
                          <Send className="w-3.5 h-3.5" />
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
                        {ev.category} · {ev.startsAt}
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
                      {ev.isRsvped ? `Going (${ev.rsvpCount})` : `RSVP · ${ev.rsvpCount} going`}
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
          title={`${activeClub.name} · Stewardship`}
        >
          <div className="space-y-5 text-xs">
            <div className="p-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-1.5">
              <div>
                <strong>Your Role:</strong> {activeClub.myRole}
              </div>
              <div className="text-[var(--mv-ink-secondary)]">
                Post access: {hasClubPermission(activeClub.myRole, 'post') ? 'Allowed' : 'Join required'} ·
                Moderation: {hasClubPermission(activeClub.myRole, 'moderate') ? 'Enabled' : 'Moderator/Owner'}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-sm">Recent Audit Trail</div>
              {activeClub.auditLogs.length === 0 ? (
                <p className="text-[var(--mv-ink-secondary)]">No recent stewardship events.</p>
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
          <p className="text-xs text-[var(--mv-ink-secondary)]">Clubs &amp; Communities</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Find your calm circle
          </h1>
        </div>
        <GlassButton size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Create Club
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
                      {club.category ?? 'Community'} · {club.memberCount} members
                    </span>
                    {!eligible && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Lock className="w-3 h-3" />
                        18+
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
                      Explore Club
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <span className="text-xs text-slate-300">
                      {club.joined ? 'Joined' : club.topics.slice(0, 2).join(' · ')}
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
        title="Create a Community Club"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-club-name" className="text-xs font-medium">
              Club Name
            </label>
            <GlassInput
              id="new-club-name"
              value={newClubName}
              onChange={(e) => setNewClubName(e.target.value)}
              placeholder="e.g. Gentle Morning Walkers"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-club-cat" className="text-xs font-medium">
              Category
            </label>
            <select
              id="new-club-cat"
              value={newClubCategory}
              onChange={(e) => setNewClubCategory(e.target.value)}
              className="w-full rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-[#0c1424]"
            >
              {CLUB_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-club-desc" className="text-xs font-medium">
              Purpose
            </label>
            <GlassInput
              id="new-club-desc"
              value={newClubDesc}
              onChange={(e) => setNewClubDesc(e.target.value)}
              placeholder="Short description of this calm space"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <GlassButton size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </GlassButton>
            <GlassButton size="sm" variant="primary" onClick={handleCreateClub}>
              Create Club
            </GlassButton>
          </div>
        </div>
      </GlassModal>
    </div>
  );
};
