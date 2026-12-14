import { Layers } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CalmHub } from './components/CalmHub';
import { RoomsExperience } from './components/RoomsExperience';
import { SanctuaryHero } from './components/SanctuaryHero';
import { CommunityCircles } from './components/CommunityCircles';
import { ReminderBanner } from './components/DailyCheckIn';
import { PathwaysExplorer } from './components/PathwaysExplorer';
import { StoryboardDrawer } from './components/StoryboardDrawer';
import { TopNav } from './components/TopNav';
import { ImmersiveSanctuary } from './three/ImmersiveSanctuary';
import {
  INITIAL_AUDIO_ROOMS,
  INITIAL_GRATITUDE_WALL,
  INITIAL_PEERS,
  INITIAL_SOCIAL_FEED,
} from './data/platformsData';
import { hasLiveChat, sendChatMessage } from './api/chatClient';
import { useCheckIn } from './hooks/useCheckIn';
import { localizePathway, UI_STRINGS } from './i18n/translations';
import {
  AudioRoom,
  ChatMessage,
  ClinicalPathway,
  FriendAction,
  GratitudePost,
  LocaleCode,
  MoodId,
  PeerRole,
  ScheduleItem,
  ScreenId,
  SocialPost,
  SocialPostCategory,
  SoundscapeId,
  SpatialDirection,
  StoryboardStep,
  SupportPeer,
} from './types/mindsync';
import {
  addGratitudeNote,
  addSocialComment,
  applyFriendAction,
  applyScheduleAction,
  createAudioRoom,
  createSocialPost,
  generateCompanionReply,
} from './utils/companionEngine';

const LANG_STORAGE_KEY = 'ravanplus.lang.v1';

/** Persian is the product's first language; English is the secondary one. */
function readStoredLang(): LocaleCode {
  try {
    const value = typeof window !== 'undefined' ? window.localStorage.getItem(LANG_STORAGE_KEY) : null;
    return value === 'en' || value === 'fa' ? value : 'fa';
  } catch {
    return 'fa';
  }
}

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-welcome',
    sender: 'companion',
    text: 'Welcome to a quiet space. Tap any feeling below or share a quick thought—no pressure to explain everything.',
    timestamp: '09:00',
  },
];

const INITIAL_SCHEDULE: ScheduleItem[] = [
  {
    id: 'sched-prop-1',
    title: 'Evening Unwind',
    timeSlot: 'Today · 9:30 PM',
    cadence: 'Daily',
    category: 'Routine',
    status: 'proposed',
    source: 'ai-agent',
  },
  {
    id: 'sched-prop-2',
    title: 'Breath Reset',
    timeSlot: 'Tomorrow · 10:00 AM',
    cadence: 'Daily',
    category: 'Breathing',
    status: 'proposed',
    source: 'ai-agent',
  },
];

export default function App() {
  const [lang, setLang] = useState<LocaleCode>(readStoredLang);
  const [activeScreen, setActiveScreen] =
    useState<Exclude<ScreenId, 'storyboard' | 'companion'>>('today');
  const [storyboardOpen, setStoryboardOpen] = useState(false);

  // Sync HTML lang and dir attributes for full RTL/LTR support
  // Persian is the default; the choice survives reloads and is announced in the document.
  useEffect(() => {
    document.documentElement.lang = lang === 'fa' ? 'fa-IR' : 'en-US';
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // A blocked storage keeps the language in memory for this visit.
    }
  }, [lang]);

  // Calm Hub state
  const [selectedMood, setSelectedMood] = useState<MoodId>('calm');
  const [breathingActive, setBreathingActive] = useState(false);
  const [activeSoundscapeId, setActiveSoundscapeId] = useState<SoundscapeId>('forest-rain');
  const [spatialDirection, setSpatialDirection] = useState<SpatialDirection>('front');
  const [azimuthDeg, setAzimuthDeg] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.65);
  const [muted, setMuted] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [breathingElapsed, setBreathingElapsed] = useState<number>(0);

  const checkIn = useCheckIn(lang);

  const focusSection = useCallback((id: string) => {
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    }, 60);
  }, []);

  const openUrgentHelp = useCallback(() => {
    setActiveScreen('pathways');
    focusSection('urgent-help');
  }, [focusSection]);

  const openCheckIn = useCallback(() => {
    setActiveScreen('today');
    focusSection('daily-check-in');
  }, [focusSection]);

  // Pathways state
  const [selectedPathwayId, setSelectedPathwayId] = useState<string>('anxiety-panic');
  const [companionContextPathway, setCompanionContextPathway] = useState<ClinicalPathway | null>(
    null,
  );

  // Companion & Scheduler state
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  /** The clinic room the companion answers inside, or null for the general one. */
  const [companionRoom, setCompanionRoom] = useState<string | null>(null);
  /** True while a model answer is in flight: one message at a time. */
  const [chatPending, setChatPending] = useState(false);
  /** The last failed turn, so the visitor can retry it instead of retyping. */
  const [failedTurn, setFailedTurn] = useState<{
    text: string;
    room: string | null;
    errorId: string;
  } | null>(null);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>(INITIAL_SCHEDULE);

  // Social & Warmth state
  const [audioRooms, setAudioRooms] = useState<AudioRoom[]>(INITIAL_AUDIO_ROOMS);
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);
  const [peers, setPeers] = useState<SupportPeer[]>(INITIAL_PEERS);
  const [socialPosts, setSocialPosts] = useState<SocialPost[]>(INITIAL_SOCIAL_FEED);
  const [gratitudePosts, setGratitudePosts] = useState<GratitudePost[]>(INITIAL_GRATITUDE_WALL);

  useEffect(() => {
    if (!autoOrbit) return;
    const interval = window.setInterval(() => {
      setAzimuthDeg((prev) => (prev + 6) % 360);
    }, 180);
    return () => window.clearInterval(interval);
  }, [autoOrbit]);

  // One 4-2-6 clock for the 2D orb, the 3D orb and the breathing sound.
  // It pauses while the tab is hidden, so the pattern never jumps on return.
  useEffect(() => {
    if (!breathingActive) {
      setBreathingElapsed(0);
      return;
    }
    let elapsed = 0;
    let startedAt = performance.now();
    let paused = false;
    const tick = () => {
      if (paused) return;
      elapsed = (performance.now() - startedAt) / 1000;
      setBreathingElapsed(elapsed);
    };
    const timer = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.hidden) {
        elapsed = (performance.now() - startedAt) / 1000;
        paused = true;
      } else {
        startedAt = performance.now() - elapsed * 1000;
        paused = false;
        tick();
      }
    };
    tick();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [breathingActive]);

  const handleSendCompanionMessage = async (
    text: string,
    pathwayOverride?: ClinicalPathway,
    roomOverride?: string | null,
  ) => {
    /*
     * The room this message belongs to, taken from the call when a room button
     * started it: `setCompanionRoom` has not been applied yet in that same
     * render, so reading it from state here would send a room's first message to
     * the general companion.
     */
    const room = roomOverride === undefined ? companionRoom : roomOverride;
    const nowLabel = new Date().toLocaleTimeString(lang === 'fa' ? 'fa-IR' : [], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: nowLabel,
      room,
    };
    /*
     * Only the turns of this room go to the model: switching rooms must not
     * carry one room's conversation into another room's answer.
     */
    const history = messages
      .filter((message) => message.id !== 'msg-welcome' && (message.room ?? null) === room)
      .slice(-6)
      .map((message) => ({
        role: message.sender === 'user' ? ('user' as const) : ('assistant' as const),
        content: message.text,
      }));
    /*
     * One answer at a time. A second send while the first is still in flight
     * duplicated the message and raced two answers into the same conversation, so
     * the button is disabled and a repeated send is ignored here as well.
     */
    if (chatPending) return;

    setMessages((prev) => [...prev, userMsg]);

    /*
     * A labelled local answer when no chat API is configured. It is shown as the
     * local engine and never as a model answer.
     */
    if (!hasLiveChat()) {
      const replyPayload = generateCompanionReply(
        text,
        selectedMood,
        pathwayOverride ?? companionContextPathway,
        lang,
      );
      setMessages((prev) => [
        ...prev,
        { id: `msg-c-${Date.now()}`, timestamp: nowLabel, source: 'local', room, ...replyPayload },
      ]);
      return;
    }

    setChatPending(true);
    let outcome;
    try {
      outcome = await sendChatMessage({ message: text, lang, room, history });
    } finally {
      setChatPending(false);
    }

    if (outcome.kind === 'error') {
      const errorId = `msg-c-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: errorId,
          sender: 'companion',
          text: outcome.problem,
          timestamp: nowLabel,
          source: 'error',
          room,
        },
      ]);
      setFailedTurn({ text, room, errorId });
      return;
    }

    setFailedTurn(null);
    if (outcome.kind !== 'local') {
      /*
       * A crisis escalation, a governance screen and an injection refusal are
       * the clinic's safety answers, not the model's words: they are labelled as
       * safety so a visitor never reads a fixed escalation as a model answer.
       */
      const source = outcome.kind === 'answer' ? 'model' : 'safety';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-c-${Date.now()}`,
          sender: 'companion',
          text: outcome.text,
          timestamp: nowLabel,
          source,
          room,
          urgent: outcome.kind === 'crisis',
        },
      ]);
    }
  };

  /*
   * From a room into the conversation in that room.
   *
   * The room's id is what the API validates and what its protocol is chosen by.
   * The chat lives on the Calm Hub screen, so this switches there and brings the
   * companion into view; a starter message can come with it, so the first thing
   * the visitor sees is their own question in the room.
   */
  const handleOpenRoomChat = (roomId: string, starter?: string) => {
    setCompanionRoom(roomId);
    setActiveScreen('today');
    focusSection('hub-companion');
    if (starter) void handleSendCompanionMessage(starter, undefined, roomId);
  };

  /**
   * Try the failed turn again.
   *
   * The error bubble and the duplicate user bubble are removed first, so a retry
   * leaves one question and one answer rather than two of each.
   */
  const handleRetryChat = () => {
    if (!failedTurn) return;
    const { text, room, errorId } = failedTurn;
    setFailedTurn(null);
    setMessages((prev) => {
      const withoutError = prev.filter((message) => message.id !== errorId);
      const index = [...withoutError]
        .reverse()
        .findIndex(
          (message) =>
            message.sender === 'user' &&
            message.text === text &&
            (message.room ?? null) === room,
        );
      if (index === -1) return withoutError;
      const at = withoutError.length - 1 - index;
      return withoutError.filter((_, position) => position !== at);
    });
    void handleSendCompanionMessage(text, undefined, room);
  };

  const handleQuickReliefFromPathway = (pathway: ClinicalPathway) => {    setCompanionContextPathway(pathway);
    setBreathingActive(true);
    setActiveScreen('today');
  };

  const handleStartWithCompanion = (pathway: ClinicalPathway) => {
    const localized = localizePathway(pathway, lang);
    setCompanionContextPathway(localized);
    setActiveScreen('today');
    handleSendCompanionMessage(localized.companionStarterPrompt, localized);
  };

  const handleSchedulePathwayPractice = (pathway: ClinicalPathway) => {
    const localized = localizePathway(pathway, lang);
    const shortName = localized.title.split('&')[0].split('و')[0].trim();
    setScheduleItems((prev) =>
      applyScheduleAction(prev, {
        type: 'add',
        title: lang === 'fa' ? `تمرین ${shortName}` : `${shortName} Practice`,
        timeSlot: lang === 'fa' ? 'فردا · ۱۸:۰۰' : 'Tomorrow · 6:00 PM',
        cadence: lang === 'fa' ? '۳ بار در هفته' : '3x Weekly',
        category: 'Routine',
        source: 'ai-agent',
        status: 'accepted',
      }),
    );
  };

  const handleCreateSocialPost = (
    content: string,
    category: SocialPostCategory,
    role: PeerRole,
  ): string | undefined => {
    const result = createSocialPost(socialPosts, content, category, role, lang);
    if (result.error) return result.error;
    setSocialPosts(result.posts);
    return undefined;
  };

  const handleToggleLikePost = (postId: string) => {
    setSocialPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.likedByMe;
        return {
          ...post,
          likedByMe: nextLiked,
          likes: nextLiked ? post.likes + 1 : Math.max(0, post.likes - 1),
        };
      }),
    );
  };

  const handleToggleHugPost = (postId: string) => {
    setSocialPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextHugged = !post.huggedByMe;
        return {
          ...post,
          huggedByMe: nextHugged,
          hugs: nextHugged ? post.hugs + 1 : Math.max(0, post.hugs - 1),
        };
      }),
    );
  };

  const handleAddComment = (postId: string, text: string) => {
    setSocialPosts((prev) => addSocialComment(prev, postId, text, lang));
  };

  const handleCreateAudioRoom = (
    title: string,
    topic: string,
    category: AudioRoom['category'],
  ): string | undefined => {
    const result = createAudioRoom(audioRooms, title, topic, category, lang);
    if (result.error) return result.error;
    setAudioRooms(result.rooms);
    return undefined;
  };

  const handlePostGratitude = (
    message: string,
    theme: GratitudePost['theme'],
    region: string,
  ): string | undefined => {
    const result = addGratitudeNote(gratitudePosts, message, theme, region, lang);
    if (result.error) return result.error;
    setGratitudePosts(result.posts);
    return undefined;
  };

  const handleHeartGratitude = (id: string) => {
    setGratitudePosts((prev) =>
      prev.map((post) => {
        if (post.id !== id) return post;
        const nextHearted = !post.heartedByMe;
        return {
          ...post,
          heartedByMe: nextHearted,
          hearts: nextHearted ? post.hearts + 1 : Math.max(0, post.hearts - 1),
        };
      }),
    );
  };

  const handleJumpToStoryboardStep = (step: StoryboardStep) => {
    if (step.presetMood) setSelectedMood(step.presetMood);
    if (step.presetSoundscape) {
      setActiveSoundscapeId(step.presetSoundscape);
      setSpatialDirection('left');
      setAzimuthDeg(270);
    }
    if (step.presetPathwayId) setSelectedPathwayId(step.presetPathwayId);

    if (step.targetScreen === 'pathways') {
      setActiveScreen('pathways');
    } else if (step.targetScreen === 'community') {
      setActiveScreen('community');
    } else {
      setActiveScreen('today');
      if (step.stageNumber === 1) setBreathingActive(true);
    }
  };

  const footerStrings = UI_STRINGS[lang].footer;

  return (
    <div className="spatial-canvas relative min-h-screen text-slate-100 pb-20 lg:pb-12">
      {/* Phones cannot keep two live WebGL contexts; the rooms screen needs its own. */}
      {activeScreen === 'rooms' ? (
        <AmbientBackdrop />
      ) : (
        <ImmersiveSanctuary breathing={breathingActive} breathingElapsed={breathingElapsed} />
      )}

      <TopNav
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'fa' : 'en'))}
        activeScreen={activeScreen}
        onSelectScreen={setActiveScreen}
        onOpenStoryboard={() => setStoryboardOpen(true)}
        onOpenUrgent={openUrgentHelp}
      />

      <ReminderBanner
        lang={lang}
        visible={checkIn.bannerVisible}
        onOpen={openCheckIn}
        onDismiss={checkIn.dismissBanner}
      />

      <main id="main" className="relative z-10 mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeScreen === 'today' && (
          <div className="mb-6">
            <SanctuaryHero
              lang={lang}
              onStartCheckIn={openCheckIn}
              onStartBreathing={() => setBreathingActive(true)}
            />
          </div>
        )}

        {activeScreen === 'today' && (
          <CalmHub
            lang={lang}
            checkIn={checkIn}
            onOpenUrgent={openUrgentHelp}
            muted={muted}
            onToggleMute={() => setMuted((prev) => !prev)}
            selectedMood={selectedMood}
            onSelectMood={setSelectedMood}
            activeSoundscapeId={activeSoundscapeId}
            onSelectSoundscape={setActiveSoundscapeId}
            spatialDirection={spatialDirection}
            onSelectDirection={setSpatialDirection}
            azimuthDeg={azimuthDeg}
            onChangeAzimuth={setAzimuthDeg}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((prev) => !prev)}
            volume={volume}
            onChangeVolume={setVolume}
            autoOrbit={autoOrbit}
            onToggleAutoOrbit={() => setAutoOrbit((prev) => !prev)}
            messages={messages}
            onSendMessage={(text) => handleSendCompanionMessage(text)}
            room={companionRoom}
            onSelectRoom={setCompanionRoom}
            chatPending={chatPending}
            canRetry={failedTurn !== null}
            onRetryChat={handleRetryChat}
            scheduleItems={scheduleItems}
            onAcceptSchedule={(id) =>
              setScheduleItems((prev) => applyScheduleAction(prev, { type: 'accept', id }))
            }
            onSnoozeSchedule={(id) =>
              setScheduleItems((prev) => applyScheduleAction(prev, { type: 'snooze', id }))
            }
            onRescheduleItem={(id, nextTimeSlot) =>
              setScheduleItems((prev) =>
                applyScheduleAction(prev, { type: 'reschedule', id, nextTimeSlot }),
              )
            }
            onToggleCompleteItem={(id) =>
              setScheduleItems((prev) => applyScheduleAction(prev, { type: 'complete', id }))
            }
            onRemoveScheduleItem={(id) =>
              setScheduleItems((prev) => applyScheduleAction(prev, { type: 'remove', id }))
            }
            onAddScheduleItem={(item) =>
              setScheduleItems((prev) =>
                applyScheduleAction(prev, { type: 'add', ...item }),
              )
            }
            breathingActive={breathingActive}
            breathingElapsed={breathingElapsed}
            onToggleBreathing={() => setBreathingActive((prev) => !prev)}
          />
        )}

        {activeScreen === 'pathways' && (
          <PathwaysExplorer
            lang={lang}
            selectedPathwayId={selectedPathwayId}
            onSelectPathway={setSelectedPathwayId}
            onQuickRelief={handleQuickReliefFromPathway}
            onStartWithCompanion={handleStartWithCompanion}
            onSchedulePathwayPractice={handleSchedulePathwayPractice}
          />
        )}

        {activeScreen === 'community' && (
          <CommunityCircles
            lang={lang}
            audioRooms={audioRooms}
            joinedRoomId={joinedRoomId}
            onToggleJoinRoom={(roomId) =>
              setJoinedRoomId((prev) => (prev === roomId ? null : roomId))
            }
            onCreateAudioRoom={handleCreateAudioRoom}
            peers={peers}
            onFriendAction={(peerId, action: FriendAction) =>
              setPeers((prev) =>
                prev.map((peer) =>
                  peer.id === peerId
                    ? { ...peer, friendStatus: applyFriendAction(peer.friendStatus, action) }
                    : peer,
                ),
              )
            }
            socialPosts={socialPosts}
            onCreateSocialPost={handleCreateSocialPost}
            onToggleLikePost={handleToggleLikePost}
            onToggleHugPost={handleToggleHugPost}
            onAddComment={handleAddComment}
            gratitudePosts={gratitudePosts}
            onPostGratitude={handlePostGratitude}
            onHeartGratitude={handleHeartGratitude}
          />
        )}
        {activeScreen === 'rooms' && (
          <RoomsExperience lang={lang} onOpenChat={handleOpenRoomChat} />
        )}
      </main>

      <footer className="relative z-10 mx-auto max-w-[1360px] border-t border-white/10 px-4 py-5 text-xs text-slate-400 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>{footerStrings.tagline}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStoryboardOpen(true)}
              className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15"
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{footerStrings.openStoryboard}</span>
            </button>
          </div>
        </div>
      </footer>

      <StoryboardDrawer
        lang={lang}
        open={storyboardOpen}
        onClose={() => setStoryboardOpen(false)}
        onJumpToStep={handleJumpToStoryboardStep}
      />
    </div>
  );
}
