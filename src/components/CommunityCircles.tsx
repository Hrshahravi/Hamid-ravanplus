import {
  Award,
  Bell,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Feather,
  Headphones,
  Heart,
  HeartHandshake,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  MessageSquareHeart,
  Moon,
  Newspaper,
  Pause,
  PhoneOff,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  ThumbsUp,
  UserCheck,
  UserPlus,
  Users,
  UserMinus,
  Wind,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  GlassNavigation,
  GlassRefractionDefs,
  RefractionPane,
  SPRING_SNAPPY,
} from '../social/glass/LiquidGlass';
import { SHARED_PODCASTS } from '../data/platformsData';
import { EXTRA_STRINGS } from '../i18n/extra';
import {
  localizeFriendStatus,
  localizeGratitudePost,
  localizePeer,
  localizeRoom,
  localizeSocialPost,
  PODCAST_FA,
  QUICK_POST_STARTERS,
  QUICK_REPLY_CHIPS,
  UI_STRINGS,
  WALL_QUICK_NOTES,
} from '../i18n/translations';
import {
  AudioRoom,
  FriendAction,
  GratitudePost,
  LocaleCode,
  PeerRole,
  SocialPost,
  SocialPostCategory,
  SupportPeer,
} from '../types/mindsync';
import {
  applyFriendAction,
  filterGratitudePosts,
  filterSocialPosts,
} from '../utils/companionEngine';

type SocialSubTab = 'feed' | 'rooms' | 'podcasts' | 'gratitude';

interface CommunityCirclesProps {
  lang: LocaleCode;
  audioRooms: AudioRoom[];
  joinedRoomId: string | null;
  onToggleJoinRoom: (roomId: string) => void;
  onCreateAudioRoom: (
    title: string,
    topic: string,
    category: AudioRoom['category'],
  ) => string | undefined;
  peers: SupportPeer[];
  onFriendAction: (peerId: string, action: FriendAction) => void;
  socialPosts: SocialPost[];
  onCreateSocialPost: (
    content: string,
    category: SocialPostCategory,
    role: PeerRole,
  ) => string | undefined;
  onToggleLikePost: (postId: string) => void;
  onToggleHugPost: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  gratitudePosts: GratitudePost[];
  onPostGratitude: (
    message: string,
    theme: GratitudePost['theme'],
    region: string,
  ) => string | undefined;
  onHeartGratitude: (id: string) => void;
}

function formatClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const POST_CATEGORY_FILTERS: {
  id: 'All' | SocialPostCategory;
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'All', Icon: LayoutGrid },
  { id: 'Check-In', Icon: MessageSquareHeart },
  { id: 'Milestone', Icon: Award },
  { id: 'Story', Icon: BookOpen },
  { id: 'Advocacy', Icon: Megaphone },
];

const QUICK_STARTER_ICONS = [Wind, Award, Megaphone];
const QUICK_REPLY_ICONS = [HeartHandshake, Sparkles, Sun];
const WALL_QUICK_ICONS = [Sun, HeartHandshake, CheckCircle2];

const ROOM_CATEGORY_FILTERS: {
  id: 'All' | AudioRoom['category'];
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'All', Icon: LayoutGrid },
  { id: 'Calm & Breath', Icon: Wind },
  { id: 'Focus & ADHD', Icon: Brain },
  { id: 'Sleep', Icon: Moon },
  { id: 'Caregivers', Icon: HeartHandshake },
];

const PODCAST_TOPICS: {
  id: string;
  labelEn: string;
  labelFa: string;
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'All', labelEn: 'All Topics', labelFa: 'همه موضوعات', Icon: LayoutGrid },
  { id: 'Nervous System Science', labelEn: 'Nervous System', labelFa: 'سیستم عصبی', Icon: Brain },
  { id: 'Self-Esteem & Burnout', labelEn: 'Self-Esteem', labelFa: 'عزت‌نفس', Icon: Sun },
  { id: 'Grief & Loss', labelEn: 'Grief & Loss', labelFa: 'سوگ و فقدان', Icon: Feather },
  { id: 'Sleep & Circadian Health', labelEn: 'Sleep Health', labelFa: 'سلامت خواب', Icon: Moon },
];

const WALL_FILTERS: {
  id: 'All' | GratitudePost['theme'];
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'All', Icon: LayoutGrid },
  { id: 'Gratitude', Icon: Sun },
  { id: 'Encouragement', Icon: HeartHandshake },
  { id: 'Quiet Win', Icon: CheckCircle2 },
];

export function CommunityCircles({
  lang,
  audioRooms,
  joinedRoomId,
  onToggleJoinRoom,
  onCreateAudioRoom,
  peers,
  onFriendAction: applyFriendToPeer,
  socialPosts,
  onCreateSocialPost,
  onToggleLikePost,
  onToggleHugPost,
  onAddComment,
  gratitudePosts,
  onPostGratitude,
  onHeartGratitude,
}: CommunityCirclesProps) {
  const dict = UI_STRINGS[lang];
  const t = dict.social;
  const ex = EXTRA_STRINGS[lang].social;

  const [activeSubTab, setActiveSubTab] = useState<SocialSubTab>('feed');
  const [friendNotice, setFriendNotice] = useState('');

  // Tab 1: Feed & Peers
  const [postCategoryFilter, setPostCategoryFilter] = useState<'All' | SocialPostCategory>('All');
  const [postDraft, setPostDraft] = useState('');
  const [postCategory, setPostCategory] = useState<SocialPostCategory>('Check-In');
  const [postRole, setPostRole] = useState<PeerRole>('Peer');
  const [postError, setPostError] = useState('');
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(
    socialPosts[0]?.id ?? null,
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [peerFilter, setPeerFilter] = useState<'all' | 'connected' | 'pending'>('all');

  // Tab 2: Clubs & Voice Rooms
  const [roomFilter, setRoomFilter] = useState<'All' | AudioRoom['category']>('All');
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [roomTitle, setRoomTitle] = useState('');
  const [roomTopic, setRoomTopic] = useState('');
  const [roomCategory, setRoomCategory] = useState<AudioRoom['category']>('Calm & Breath');
  const [roomError, setRoomError] = useState('');

  // Tab 3: Shared Podcasts
  const [podcastFilter, setPodcastFilter] = useState<string>('All');
  const [activePodcastId, setActivePodcastId] = useState<string | null>(null);
  const [podcastPlaying, setPodcastPlaying] = useState(false);
  const [podcastProgress, setPodcastProgress] = useState<Record<string, number>>({});
  const podcastProgressRef = useRef(podcastProgress);
  podcastProgressRef.current = podcastProgress;

  // Tab 4: Gratitude Wall
  const [gratitudeDraft, setGratitudeDraft] = useState('');
  const [gratitudeTheme, setGratitudeTheme] = useState<GratitudePost['theme']>('Gratitude');
  const [gratitudeError, setGratitudeError] = useState('');
  const [wallFilter, setWallFilter] = useState<'All' | GratitudePost['theme']>('All');

  useEffect(() => {
    if (!podcastPlaying || !activePodcastId) return;
    const timer = window.setInterval(() => {
      const target = SHARED_PODCASTS.find((p) => p.id === activePodcastId);
      if (!target) return;
      setPodcastProgress((prev) => {
        const current = prev[activePodcastId] ?? 0;
        const next = Math.min(current + 1, target.durationSec);
        return { ...prev, [activePodcastId]: next };
      });
      // Episode finished: stop and rewind so Listen replays it.
      if ((podcastProgressRef.current[activePodcastId] ?? 0) + 1 >= target.durationSec) {
        setPodcastPlaying(false);
        setPodcastProgress((prev) => ({ ...prev, [activePodcastId]: 0 }));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [podcastPlaying, activePodcastId]);

  const narrationSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';
  const langRef = useRef(lang);
  langRef.current = lang;

  // Leaving the podcasts tab stops playback.
  useEffect(() => {
    if (activeSubTab !== 'podcasts') setPodcastPlaying(false);
  }, [activeSubTab]);

  // Spoken narration of the episode summary using the device voice (no network).
  useEffect(() => {
    if (!narrationSupported) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    if (!podcastPlaying || !activePodcastId) return;
    const pod = SHARED_PODCASTS.find((p) => p.id === activePodcastId);
    if (!pod) return;
    const fa = PODCAST_FA[pod.id];
    const isFa = langRef.current === 'fa';
    const text = `${isFa && fa ? fa.title : pod.title}. ${isFa && fa ? fa.summary : pod.summary}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isFa ? 'fa-IR' : 'en-US';
    utterance.rate = 0.92;
    synth.speak(utterance);
    return () => synth.cancel();
  }, [podcastPlaying, activePodcastId, narrationSupported]);

  const subTabs: { id: SocialSubTab; label: string; Icon: typeof Newspaper }[] = [
    { id: 'feed', label: t.tabs.feed, Icon: Newspaper },
    { id: 'rooms', label: t.tabs.rooms, Icon: Radio },
    { id: 'podcasts', label: t.tabs.podcasts, Icon: Headphones },
    { id: 'gratitude', label: t.tabs.gratitude, Icon: Heart },
  ];

  const connectedCount = peers.filter((p) => p.friendStatus === 'connected').length;
  const pendingCount = peers.filter(
    (p) => p.friendStatus === 'pending' || p.friendStatus === 'incoming',
  ).length;
  const filteredPeers = peers
    .filter((p) => {
      if (peerFilter === 'connected') return p.friendStatus === 'connected';
      if (peerFilter === 'pending') {
        return p.friendStatus === 'pending' || p.friendStatus === 'incoming';
      }
      return true;
    })
    .map((p) => localizePeer(p, lang));

  const onFriendAction = (peerId: string, action: FriendAction) => {
    const peer = peers.find((p) => p.id === peerId);
    if (!peer) return;
    const nextStatus = applyFriendAction(peer.friendStatus, action);
    if (nextStatus === peer.friendStatus) return;
    applyFriendToPeer(peerId, action);
    setFriendNotice(ex.notice[action](localizePeer(peer, lang).name));
  };

  const filteredPosts = filterSocialPosts(socialPosts, postCategoryFilter).map((p) =>
    localizeSocialPost(p, lang),
  );
  const filteredRooms = (
    roomFilter === 'All' ? audioRooms : audioRooms.filter((r) => r.category === roomFilter)
  ).map((r) => localizeRoom(r, lang));

  const filteredPodcasts =
    podcastFilter === 'All'
      ? SHARED_PODCASTS
      : SHARED_PODCASTS.filter((p) => p.topic === podcastFilter);

  const rawActiveRoom = audioRooms.find((r) => r.id === joinedRoomId) ?? null;
  const activeRoom = rawActiveRoom ? localizeRoom(rawActiveRoom, lang) : null;

  const handleSubmitPost = (e: FormEvent) => {
    e.preventDefault();
    const err = onCreateSocialPost(postDraft, postCategory, postRole);
    if (err) {
      setPostError(err);
      return;
    }
    setPostError('');
    setPostDraft('');
  };

  const handleSubmitComment = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    onAddComment(postId, text);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const handleSubmitCreateRoom = (e: FormEvent) => {
    e.preventDefault();
    const err = onCreateAudioRoom(roomTitle, roomTopic, roomCategory);
    if (err) {
      setRoomError(err);
      return;
    }
    setRoomError('');
    setRoomTitle('');
    setRoomTopic('');
    setShowCreateRoom(false);
  };

  const handleTogglePodcast = (id: string) => {
    if (activePodcastId === id) {
      setPodcastPlaying((prev) => !prev);
    } else {
      setActivePodcastId(id);
      setPodcastPlaying(true);
    }
  };

  const handleGratitudeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const err = onPostGratitude(gratitudeDraft, gratitudeTheme, t.globalCircle);
    if (err) {
      setGratitudeError(err);
      return;
    }
    setGratitudeError('');
    setGratitudeDraft('');
  };

  return (
    /*
     * mvg-stage: the social module stands on a surface of its own.
     *
     * What is painted behind this screen is the 3D sanctuary, and its large teal
     * light orb was being blurred into a mint disc by every card's
     * backdrop-filter. Filling the cards more and more opaque barely moved it,
     * because 6% of a near-white orb over a dark card is still visible. This
     * layer covers the canvas for the social screen only, so the cards filter the
     * social stage instead: the orb cannot bleed through, and the cards stay
     * translucent glass because there is nothing bright left behind them.
     */
    <div className="mvg-scope mvg-stage space-y-6">
      {/* Header + Active Room Banner */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-sky-200/85">{t.eyebrow}</p>
          <h1 className="font-display text-2xl font-semibold text-slate-50">{t.heading}</h1>
          <p className="mt-1 max-w-2xl text-[11px] text-slate-400">{ex.privacyNote}</p>
        </div>

        {activeRoom && (
          <div className="mvg-surface mvg-thin flex items-center gap-3 self-start rounded-2xl px-4 py-2 text-xs text-slate-100">
            <Radio aria-hidden="true" className="h-4 w-4 text-emerald-300" />
            <span>
              {t.inRoomPrefix} {activeRoom.title}
            </span>
            <button
              type="button"
              onClick={() => onToggleJoinRoom(activeRoom.id)}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 font-medium hover:bg-white/20"
            >
              <PhoneOff aria-hidden="true" className="h-3 w-3" />
              <span>{t.leave}</span>
            </button>
          </div>
        )}
      </div>

      {/* The displacement filter for every glass pane in this module. Mounted
          once, here, so the social module owns it and the clinic does not. */}
      <GlassRefractionDefs />

      {/* 4 Interactive Sub-Tabs, on the social module's floating glass bar. */}
      <GlassNavigation className="flex flex-wrap gap-2">
        <div
          role="tablist"
          aria-label={lang === 'fa' ? 'بخش‌های شبکۀ همدلی' : 'Social community sections'}
          className="flex flex-wrap items-center gap-2"
        >
          {subTabs.map(({ id, label, Icon }) => {
            const active = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(id)}
                className={`relative inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active ? 'text-[#04121c]' : 'text-[#9aa6b8] hover:text-[#f4f7fb]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mvg-social-tab-lens"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-[#d6f1ff] shadow-[0_6px_18px_-6px_rgba(124,198,238,0.85)]"
                  />
                )}
                <Icon aria-hidden="true" className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </GlassNavigation>

      {/* TAB 1: FEED & PEERS (ADD FRIEND) */}
      {activeSubTab === 'feed' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <RefractionPane className="space-y-4 rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-50">
                  {t.feedHeading}
                </h2>
                <span className="font-mono text-xs text-slate-400">{t.rolesSubtitle}</span>
              </div>

              {/* 1-Tap Quick Post Starters */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {QUICK_POST_STARTERS.map((starter, idx) => {
                  const Icon = QUICK_STARTER_ICONS[idx] ?? Wind;
                  const label = lang === 'fa' ? starter.labelFa : starter.labelEn;
                  const content = lang === 'fa' ? starter.contentFa : starter.contentEn;
                  return (
                    <button
                      key={starter.id}
                      type="button"
                      onClick={() => onCreateSocialPost(content, starter.category, starter.role)}
                      className="mvg-surface mvg-thin inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-100 hover:bg-white/15 whitespace-nowrap"
                    >
                      <Icon aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                      <span>+ {label}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleSubmitPost} className="space-y-3 border-t border-white/10 pt-3">
                <label htmlFor="social-post-input" className="sr-only">
                  {t.postInputLabel}
                </label>
                <textarea
                  id="social-post-input"
                  rows={2}
                  value={postDraft}
                  onChange={(e) => {
                    setPostDraft(e.target.value);
                    if (postError) setPostError('');
                  }}
                  placeholder={t.postPlaceholder}
                  className="w-full rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t.postCategoryLabel}
                    value={postCategory}
                    onChange={(e) => setPostCategory(e.target.value as SocialPostCategory)}
                    className="h-9 cursor-pointer rounded-xl border border-white/15 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
                  >
                    <option value="Check-In">{dict.postCategories['Check-In']}</option>
                    <option value="Milestone">{dict.postCategories.Milestone}</option>
                    <option value="Story">{dict.postCategories.Story}</option>
                    <option value="Advocacy">{dict.postCategories.Advocacy}</option>
                  </select>
                  <select
                    aria-label={t.postRoleLabel}
                    value={postRole}
                    onChange={(e) => setPostRole(e.target.value as PeerRole)}
                    className="h-9 cursor-pointer rounded-xl border border-white/15 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
                  >
                    <option value="Peer">{dict.roles.Peer}</option>
                    <option value="Support Seeker">{dict.roles['Support Seeker']}</option>
                    <option value="Facilitator">{dict.roles.Facilitator}</option>
                    <option value="Storyteller">{dict.roles.Storyteller}</option>
                    <option value="Advocate">{dict.roles.Advocate}</option>
                  </select>
                  <button
                    type="submit"
                    className="ms-auto inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100 whitespace-nowrap"
                  >
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{t.sharePost}</span>
                  </button>
                </div>
                {postError && (
                  <p role="alert" className="text-xs text-amber-300">
                    {postError}
                  </p>
                )}
              </form>
            </RefractionPane>

            {/* Category Filters + Living Feed */}
            <section aria-label={t.feedHeading} className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {POST_CATEGORY_FILTERS.map(({ id, Icon }) => {
                  const active = postCategoryFilter === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPostCategoryFilter(id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-sky-200 text-slate-950'
                          : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>{dict.postCategories[id]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3" data-testid="social-feed-list">
                {filteredPosts.length === 0 && (
                  <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                    {ex.empty}
                  </p>
                )}
                {filteredPosts.map((post) => {
                  const commentsOpen = openCommentsPostId === post.id;
                  return (
                    <article
                      key={post.id}
                      className="mvg-surface mvg-regular mvg-holo space-y-3 rounded-3xl p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-semibold text-slate-50">
                            {post.author}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {dict.roles[post.role]} · {post.city} · {dict.postCategories[post.category]}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {post.createdAt}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-slate-100">{post.content}</p>

                      {/* Reaction & Comment Actions */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          aria-pressed={Boolean(post.likedByMe)}
                          onClick={() => onToggleLikePost(post.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-mono tabular-nums transition-all ${
                            post.likedByMe
                              ? 'border-sky-300/60 bg-sky-300/20 text-sky-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <ThumbsUp aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {t.supportBtn} {post.likes}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={Boolean(post.huggedByMe)}
                          onClick={() => onToggleHugPost(post.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-mono tabular-nums transition-all ${
                            post.huggedByMe
                              ? 'border-rose-300/60 bg-rose-300/20 text-rose-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <HeartHandshake aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {t.warmHugBtn} {post.hugs}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-expanded={commentsOpen}
                          onClick={() =>
                            setOpenCommentsPostId((prev) => (prev === post.id ? null : post.id))
                          }
                          className="mvg-surface mvg-thin ms-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15"
                        >
                          <MessageCircle aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                          <span>
                            {t.repliesBtn} ({post.comments.length})
                          </span>
                        </button>
                      </div>

                      {commentsOpen && (
                        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                          {post.comments.length > 0 && (
                            <div className="space-y-2">
                              {post.comments.map((comment) => (
                                <div
                                  key={comment.id}
                                  className="rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                                >
                                  <p className="text-[11px] text-slate-400">
                                    <span className="font-semibold text-slate-200">
                                      {comment.author}
                                    </span>{' '}
                                    · {dict.roles[comment.role]} · {comment.createdAt}
                                  </p>
                                  <p className="mt-0.5 text-slate-100">{comment.text}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* 1-Tap Encouragement Chips */}
                          <div className="flex flex-wrap gap-1.5">
                            {QUICK_REPLY_CHIPS.map((chip, idx) => {
                              const Icon = QUICK_REPLY_ICONS[idx] ?? HeartHandshake;
                              const label = lang === 'fa' ? chip.labelFa : chip.labelEn;
                              const text = lang === 'fa' ? chip.textFa : chip.textEn;
                              return (
                                <button
                                  key={chip.id}
                                  type="button"
                                  onClick={() => onAddComment(post.id, text)}
                                  className="mvg-surface mvg-thin inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-sky-200 hover:bg-white/15"
                                >
                                  <Icon aria-hidden="true" className="h-3 w-3" />
                                  <span>{label}</span>
                                </button>
                              );
                            })}
                          </div>

                          <form
                            onSubmit={(e) => handleSubmitComment(e, post.id)}
                            className="flex gap-2"
                          >
                            <input
                              type="text"
                              aria-label={`${t.replyBtn} ${post.author}`}
                              value={commentDrafts[post.id] ?? ''}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder={t.replyPlaceholder}
                              className="h-9 flex-1 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-300/60 focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="inline-flex h-9 items-center gap-1 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                            >
                              <Send aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>{t.replyBtn}</span>
                            </button>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          {/* People & Add Friend Directory */}
          <aside className="space-y-4 lg:col-span-5">
            <section
              aria-labelledby="peers-directory-heading"
              className="mvg-surface mvg-regular mvg-holo space-y-4 rounded-3xl p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="peers-directory-heading"
                    className="font-display text-base font-semibold text-slate-50"
                  >
                    {t.peersHeading}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {t.peersSummary(connectedCount, pendingCount)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('rooms')}
                  className="mvg-surface mvg-thin inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-white/15"
                >
                  <Radio aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t.voiceClubsBtn}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={peerFilter === 'all'}
                  onClick={() => setPeerFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    peerFilter === 'all'
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Users aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    {t.filterAll} ({peers.length})
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={peerFilter === 'connected'}
                  onClick={() => setPeerFilter('connected')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    peerFilter === 'connected'
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    {t.filterConnected} ({connectedCount})
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={peerFilter === 'pending'}
                  onClick={() => setPeerFilter('pending')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    peerFilter === 'pending'
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    {t.filterPending} ({pendingCount})
                  </span>
                </button>
              </div>

              <div className="space-y-3" data-testid="peers-directory-list">
                <p role="status" className="min-h-[1rem] text-xs text-emerald-300">
                  {friendNotice}
                </p>
                {filteredPeers.length === 0 && (
                  <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                    {ex.empty}
                  </p>
                )}
                {filteredPeers.map((peer) => {
                  const status = peer.friendStatus;
                  return (
                    <div
                      key={peer.id}
                      className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-semibold text-slate-100">
                            {peer.name}
                          </h3>
                          <p className="text-xs text-sky-200/90">
                            {dict.roles[peer.role]} · {peer.city} · {peer.languages}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {status === 'none' && (
                            <button
                              type="button"
                              onClick={() => onFriendAction(peer.id, 'send')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-200 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-100 whitespace-nowrap"
                            >
                              <UserPlus aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>{localizeFriendStatus('none', lang)}</span>
                            </button>
                          )}
                          {status === 'pending' && (
                            <>
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-100 whitespace-nowrap">
                                <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                                {ex.friendRequestSent}
                              </span>
                              <button
                                type="button"
                                onClick={() => onFriendAction(peer.id, 'cancel')}
                                className="mvg-surface mvg-thin inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/15 whitespace-nowrap"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                                {ex.friendCancel}
                              </button>
                            </>
                          )}
                          {status === 'incoming' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onFriendAction(peer.id, 'accept')}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-200 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                                {ex.friendAccept}
                              </button>
                              <button
                                type="button"
                                onClick={() => onFriendAction(peer.id, 'decline')}
                                className="mvg-surface mvg-thin inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/15 whitespace-nowrap"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                                {ex.friendDecline}
                              </button>
                            </>
                          )}
                          {status === 'connected' && (
                            <>
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-300/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 whitespace-nowrap">
                                <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                                {localizeFriendStatus('connected', lang)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onFriendAction(peer.id, 'remove')}
                                className="mvg-surface mvg-thin inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/15 whitespace-nowrap"
                              >
                                <UserMinus aria-hidden="true" className="h-3 w-3" />
                                {ex.friendRemove}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-300">
                        {peer.focusArea} — {peer.bio}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* TAB 2: CLUBS & VOICE ROOMS */}
      {activeSubTab === 'rooms' && (
        <section
          aria-labelledby="audio-rooms-heading"
          className="mvg-surface mvg-regular mvg-holo space-y-5 rounded-3xl p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="audio-rooms-heading" className="font-display text-lg font-semibold text-slate-50">
                {t.roomsHeading}
              </h2>
              <p className="text-xs text-slate-400">{t.roomsSubheading}</p>
              <p className="mt-1 text-[11px] text-slate-500">{ex.roomsNote}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateRoom((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-200 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-100"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{t.createRoomBtn}</span>
            </button>
          </div>

          {showCreateRoom && (
            <form
              onSubmit={handleSubmitCreateRoom}
              className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.04] p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  aria-label={t.roomTitleLabel}
                  value={roomTitle}
                  onChange={(e) => {
                    setRoomTitle(e.target.value);
                    if (roomError) setRoomError('');
                  }}
                  placeholder={t.roomTitlePlaceholder}
                  className="h-10 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-300/60 focus:outline-none"
                />
                <input
                  type="text"
                  aria-label={t.roomTopicLabel}
                  value={roomTopic}
                  onChange={(e) => {
                    setRoomTopic(e.target.value);
                    if (roomError) setRoomError('');
                  }}
                  placeholder={t.roomTopicPlaceholder}
                  className="h-10 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-300/60 focus:outline-none"
                />
                <select
                  aria-label={t.roomCategoryLabel}
                  value={roomCategory}
                  onChange={(e) => setRoomCategory(e.target.value as AudioRoom['category'])}
                  className="h-10 cursor-pointer rounded-xl border border-white/15 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
                >
                  <option value="Calm & Breath">{dict.roomCategories['Calm & Breath']}</option>
                  <option value="Focus & ADHD">{dict.roomCategories['Focus & ADHD']}</option>
                  <option value="Sleep">{dict.roomCategories.Sleep}</option>
                  <option value="Caregivers">{dict.roomCategories.Caregivers}</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                {roomError ? (
                  <p role="alert" className="text-xs text-amber-300">
                    {roomError}
                  </p>
                ) : (
                  <span className="text-xs text-slate-400">{t.roomHint}</span>
                )}
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                >
                  <Radio aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t.openRoomBtn}</span>
                </button>
              </div>
            </form>
          )}

          {/* Topic Filter Bar */}
          <div className="flex flex-wrap gap-2">
            {ROOM_CATEGORY_FILTERS.map(({ id, Icon }) => {
              const active = roomFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRoomFilter(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{dict.roomCategories[id]}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="voice-rooms-list">
            {filteredRooms.map((room) => {
              const isJoined = joinedRoomId === room.id;
              const displayCount = isJoined ? room.listeners + 1 : room.listeners;
              return (
                <div
                  key={room.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors ${
                    isJoined
                      ? 'border-sky-300/50 bg-sky-300/[0.08]'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-xs text-slate-400">
                      <span className={room.isLive ? 'font-semibold text-emerald-300' : 'text-slate-400'}>
                        {room.scheduleLabel}
                      </span>
                      <span>
                        {' '}
                        · {dict.roomCategories[room.category]} · {room.host} · {room.region}
                      </span>
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-50">
                      {room.title}
                    </h3>
                    <p className="text-xs text-slate-300">{room.topic}</p>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-300 tabular-nums">
                      <Users aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                      {t.listeningCount(displayCount)}
                    </span>

                    <button
                      type="button"
                      onClick={() => onToggleJoinRoom(room.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                        isJoined
                          ? 'mvg-surface mvg-thin text-sky-200 border-sky-300/50'
                          : 'bg-sky-200 text-slate-950 hover:bg-sky-100'
                      }`}
                    >
                      {isJoined ? (
                        <>
                          <PhoneOff aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{t.leaveRoom}</span>
                        </>
                      ) : room.isLive ? (
                        <>
                          <Radio aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{t.joinAudio}</span>
                        </>
                      ) : (
                        <>
                          <Bell aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{t.notifyMe}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: SHARED PODCASTS */}
      {activeSubTab === 'podcasts' && (
        <section
          aria-labelledby="podcasts-heading"
          className="mvg-surface mvg-regular mvg-holo space-y-5 rounded-3xl p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="podcasts-heading" className="font-display text-lg font-semibold text-slate-50">
                {t.podcastsHeading}
              </h2>
              <p className="text-xs text-slate-400">{t.podcastsSubheading}</p>
            </div>
            <Headphones aria-hidden="true" className="h-5 w-5 text-sky-300" />
          </div>
          <p className="text-[11px] text-slate-400">
            {narrationSupported ? ex.narrationOn : ex.narrationOff}
          </p>

          <div className="flex flex-wrap gap-2">
            {PODCAST_TOPICS.map(({ id, labelEn, labelFa, Icon }) => {
              const active = podcastFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPodcastFilter(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{lang === 'fa' ? labelFa : labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredPodcasts.map((pod) => {
              const isActive = activePodcastId === pod.id;
              const isPodPlaying = isActive && podcastPlaying;
              const elapsed = podcastProgress[pod.id] ?? 0;
              const podFa = PODCAST_FA[pod.id];
              const podTitle = lang === 'fa' && podFa ? podFa.title : pod.title;
              const podSpeaker = lang === 'fa' && podFa ? podFa.speaker : pod.speaker;
              const podTopic = lang === 'fa' && podFa ? podFa.topicLabel : pod.topic;
              const podSummary = lang === 'fa' && podFa ? podFa.summary : pod.summary;

              return (
                <div
                  key={pod.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs text-sky-200/85">
                      {podTopic} · {podSpeaker}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-100">
                      {podTitle}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-300">{podSummary}</p>
                  </div>

                  <div className="space-y-2.5 border-t border-white/10 pt-3">
                    <div dir="ltr" className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={pod.durationSec}
                        value={elapsed}
                        aria-label={`${podTitle} — ${formatClock(elapsed)}`}
                        aria-valuetext={`${formatClock(elapsed)} / ${pod.durationLabel}`}
                        onChange={(e) =>
                          setPodcastProgress((prev) => ({
                            ...prev,
                            [pod.id]: Number(e.target.value),
                          }))
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-sky-300"
                      />
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatClock(elapsed)} / {pod.durationLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        aria-label={`${t.resetBtn} ${podTitle}`}
                        onClick={() =>
                          setPodcastProgress((prev) => ({ ...prev, [pod.id]: 0 }))
                        }
                        className="mvg-surface mvg-thin inline-flex h-9 items-center gap-1 rounded-xl px-3 text-xs text-slate-300 hover:bg-white/15"
                      >
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{t.resetBtn}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={
                          isPodPlaying ? `${t.pauseBtn} ${podTitle}` : `${t.listenBtn} ${podTitle}`
                        }
                        onClick={() => handleTogglePodcast(pod.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
                      >
                        {isPodPlaying ? (
                          <>
                            <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>{t.pauseBtn}</span>
                          </>
                        ) : (
                          <>
                            <Play aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>{t.listenBtn}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: ANONYMOUS GRATITUDE & KINDNESS WALL */}
      {activeSubTab === 'gratitude' && (
        <section
          aria-labelledby="gratitude-wall-heading"
          className="mvg-surface mvg-regular mvg-holo space-y-5 rounded-3xl p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="gratitude-wall-heading"
                className="font-display text-lg font-semibold text-slate-50"
              >
                {t.gratitudeHeading}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">{t.gratitudeSubheading}</p>
            </div>
          </div>

          {/* 1-Tap Quick Kindness Buttons */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {WALL_QUICK_NOTES.map((note, idx) => {
              const Icon = WALL_QUICK_ICONS[idx] ?? Sun;
              const label = lang === 'fa' ? note.labelFa : note.labelEn;
              const message = lang === 'fa' ? note.messageFa : note.messageEn;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onPostGratitude(message, note.theme, t.globalCircle)}
                  className="mvg-surface mvg-thin inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-100 transition-all hover:bg-white/15 whitespace-nowrap"
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                  <span>+ {label}</span>
                </button>
              );
            })}
          </div>

          {/* Optional Short Note Input */}
          <form onSubmit={handleGratitudeSubmit} className="space-y-2.5 border-b border-white/10 pb-4">
            <label htmlFor="gratitude-note-input" className="sr-only">
              {t.gratitudeHeading}
            </label>
            <textarea
              id="gratitude-note-input"
              rows={2}
              value={gratitudeDraft}
              onChange={(e) => {
                setGratitudeDraft(e.target.value);
                if (gratitudeError) setGratitudeError('');
              }}
              placeholder={t.gratitudePlaceholder}
              className="w-full rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
            />
            <div className="flex gap-2">
              <select
                aria-label={t.gratitudeThemeLabel}
                value={gratitudeTheme}
                onChange={(e) =>
                  setGratitudeTheme(e.target.value as GratitudePost['theme'])
                }
                className="h-9 flex-1 cursor-pointer rounded-xl border border-white/15 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none sm:max-w-xs"
              >
                <option value="Gratitude">{dict.gratitudeThemes.Gratitude}</option>
                <option value="Encouragement">{dict.gratitudeThemes.Encouragement}</option>
                <option value="Quiet Win">{dict.gratitudeThemes['Quiet Win']}</option>
              </select>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100 whitespace-nowrap"
              >
                <Send aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{t.postAnonymously}</span>
              </button>
            </div>
            {gratitudeError && (
              <p role="alert" className="text-xs text-amber-300">
                {gratitudeError}
              </p>
            )}
          </form>

          {/* Theme Filter Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {WALL_FILTERS.map(({ id, Icon }) => {
              const active = wallFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWallFilter(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-200 text-slate-950'
                      : 'mvg-surface mvg-thin text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-3 w-3" />
                  <span>{dict.gratitudeThemes[id]}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="gratitude-wall-feed">
            {filterGratitudePosts(gratitudePosts, wallFilter).length === 0 && (
              <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                {ex.empty}
              </p>
            )}
            {filterGratitudePosts(gratitudePosts, wallFilter)
              .map((p) => localizeGratitudePost(p, lang))
              .map((post) => (
                <article
                  key={post.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {dict.gratitudeThemes[post.theme]} · {post.region}
                      </span>
                      <span className="font-mono">{post.createdAt}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-100">{post.message}</p>
                  </div>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      aria-pressed={Boolean(post.heartedByMe)}
                      aria-label={`${dict.gratitudeThemes[post.theme]} — ${post.hearts}`}
                      onClick={() => onHeartGratitude(post.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-mono tabular-nums transition-all ${
                        post.heartedByMe
                          ? 'border-rose-300/60 bg-rose-300/20 text-rose-100 shadow-md shadow-rose-500/20 scale-105'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Heart aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>{post.hearts}</span>
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
