import { Layers } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CalmHub } from './components/CalmHub';
import { RoomsExperience } from './components/RoomsExperience';
import { SanctuaryHero } from './components/SanctuaryHero';
import { ReminderBanner } from './components/DailyCheckIn';
import { PathwaysExplorer } from './components/PathwaysExplorer';
import { StoryboardDrawer } from './components/StoryboardDrawer';
import { TopNav } from './components/TopNav';
import { TrustCenter } from './components/TrustCenter';
import { ClinicRequestsPanel } from './components/ClinicRequestsPanel';
import { ImmersiveSanctuary } from './three/ImmersiveSanctuary';
import { ROOMS } from './three/rooms/roomsData';
import { chatHash, hashFor, parseHash } from './routing';
import type { AppRoute, AppScreen } from './routing';
import {
  INITIAL_AUDIO_ROOMS,
  INITIAL_GRATITUDE_WALL,
  INITIAL_PEERS,
  INITIAL_SOCIAL_FEED,
} from './data/platformsData';
import { hasLiveChat, sendChatMessage } from './api/chatClient';
import type { ChatOutcome } from './api/chatClient';
import {
  deleteConversation,
  ensureAnonymousSession,
  listConversationMessages,
  listConversations,
} from './api/accountClient';
import { useCheckIn } from './hooks/useCheckIn';
import { localizePathway, UI_STRINGS } from './i18n/translations';
import { NOOR_WELCOME_FA } from './data/noorGreeting';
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
import { recordBreathingSeconds } from './utils/weeklyReview';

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
    text: NOOR_WELCOME_FA,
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

/** The clinic's eight room ids, as the hash and the chat API both expect them. */
const ROOM_IDS = ROOMS.map((room) => room.id);

/**
 * The chat page and its 3D doctor load only when the chat opens, so the home
 * screen does not carry Three.js for a page the visitor has not asked for.
 */
const CompanionChatPage = lazy(() =>
  import('./components/CompanionChatPage').then((module) => ({
    default: module.CompanionChatPage,
  })),
);

/**
 * The Hamdeli Network: the MINDVERSE module (its own navigation, 3D worlds,
 * clubs, academy and wellness) loads only when its screen opens.
 */
const HamdeliNetwork = lazy(() =>
  import('./hamdeli/HamdeliNetwork').then((module) => ({
    default: module.HamdeliNetwork,
  })),
);

/** The consultation page with its 3D assistant loads only when it is opened. */
const ConsultationPage = lazy(() =>
  import('./components/ConsultationPage').then((module) => ({
    default: module.ConsultationPage,
  })),
);

export default function App() {
  const [lang, setLang] = useState<LocaleCode>(readStoredLang);
  /*
   * The address bar is where the visitor is: a screen, or the companion's own
   * page and its room. A refresh, the browser's back button and a shared link
   * therefore all open the same place.
   */
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHash(typeof window === 'undefined' ? '' : window.location.hash, ROOM_IDS),
  );
  const [storyboardOpen, setStoryboardOpen] = useState(false);
  const activeScreen = route.screen;
  const chatOpen = route.chatOpen;
  /** The clinic room the companion answers inside, or null for the general one. */
  const companionRoom = chatOpen ? route.chatRoom : null;
  /** The room of the consultation page; the page has its own address. */
  const [consultRoom, setConsultRoom] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setRoute(parseHash(window.location.hash, ROOM_IDS));
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const navigate = useCallback((hash: string) => {
    setRoute(parseHash(hash, ROOM_IDS));
    if (typeof window !== 'undefined' && window.location.hash !== hash) {
      window.location.hash = hash;
    }
  }, []);

  const handleSelectScreen = useCallback(
    (screen: AppScreen) => navigate(hashFor(screen)),
    [navigate],
  );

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

  const openCheckIn = useCallback(() => {
    navigate(hashFor('today'));
    focusSection('daily-check-in');
  }, [focusSection, navigate]);

  // Pathways state
  const [selectedPathwayId, setSelectedPathwayId] = useState<string>('anxiety-panic');
  const [companionContextPathway, setCompanionContextPathway] = useState<ClinicalPathway | null>(
    null,
  );

  // Companion & Scheduler state
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  /** True while a model answer is in flight: one message at a time. */
  const [chatPending, setChatPending] = useState(false);
  /** The synchronous guard: a repeated Enter cannot send twice before the render. */
  const chatInFlight = useRef(false);
  /** Aborts the in-flight request when the visitor cancels or leaves the page. */
  const chatAbort = useRef<AbortController | null>(null);
  /** The last failed turn, so the visitor can retry it instead of retyping. */
  const [failedTurn, setFailedTurn] = useState<{
    text: string;
    room: string | null;
    errorId: string;
  } | null>(null);
  /** The anonymous conversation this browser's session continues, per room. */
  const conversationByRoom = useRef<Record<string, string>>({});
  /** Set when a stored conversation is opened explicitly, so auto-restore skips its own load. */
  const skipAutoRestore = useRef<string | null>(null);

  /*
   * Anonymous by default: on opening the companion's page the Worker creates
   * (or reads) the anonymous session cookie, and this room's latest stored
   * conversation is restored. Without the account database every call fails
   * quietly and the page stays usable for this visit.
   */
  useEffect(() => {
    const onConsult = activeScreen === 'consult' && !chatOpen;
    if ((!chatOpen && !onConsult) || !hasLiveChat()) return;
    const room = onConsult ? consultRoom : companionRoom;
    const roomKey = room ?? 'general';
    if (skipAutoRestore.current === roomKey) {
      skipAutoRestore.current = null;
      return;
    }
    let cancelled = false;
    void (async () => {
      const session = await ensureAnonymousSession();
      if (cancelled || !session.ok) return;
      const listed = await listConversations();
      if (cancelled || !listed.ok) return;
      const latest = (listed.conversations ?? []).find(
        (conversation) => (conversation.room ?? null) === room,
      );
      if (!latest) return;
      conversationByRoom.current[roomKey] = latest.id;
      const stored = await listConversationMessages(latest.id);
      if (cancelled || !stored.ok) return;
      setMessages((prev) => {
        const known = new Set(prev.map((message) => message.id));
        const restored: ChatMessage[] = [];
        for (const row of stored.messages ?? []) {
          if (!row || typeof row.text !== 'string' || known.has(row.id)) continue;
          restored.push({
            id: row.id,
            sender: row.sender === 'user' ? 'user' : 'companion',
            text: row.text,
            timestamp: new Date(row.created_at ?? Date.now()).toLocaleTimeString(
              lang === 'fa' ? 'fa-IR' : [],
              { hour: '2-digit', minute: '2-digit' },
            ),
            source:
              row.sender === 'companion'
                ? row.source === 'model'
                  ? 'model'
                  : 'safety'
                : undefined,
            room: row.room ?? null,
          });
        }
        return restored.length > 0
          ? [
              ...prev.filter((message) => message.id === 'msg-welcome'),
              ...restored,
              ...prev.filter((message) => message.id !== 'msg-welcome'),
            ]
          : prev;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [chatOpen, activeScreen, companionRoom, consultRoom, lang]);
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
      // The private weekly review counts the seconds actually breathed here.
      if (elapsed >= 1) recordBreathingSeconds(elapsed);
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
     * carry one room's conversation into another room's answer. A failed error
     * bubble, and the user bubble a retry sends again, are left out, so a retry
     * never reads the failed turn back as part of the conversation.
     */
    const turns = messages.filter(
      (message) =>
        message.id !== 'msg-welcome' &&
        (message.room ?? null) === room &&
        message.source !== 'error',
    );
    const lastTurn = turns[turns.length - 1];
    if (lastTurn && lastTurn.sender === 'user' && lastTurn.text === text) turns.pop();
    const history = turns.slice(-6).map((message) => ({
      role: message.sender === 'user' ? ('user' as const) : ('assistant' as const),
      content: message.text,
    }));
    /*
     * One answer at a time. A second send while the first is still in flight
     * duplicated the message and raced two answers into the same conversation, so
     * the button is disabled, a repeated send is ignored here, and the ref closes
     * the gap before the disabled state has rendered.
     */
    if (chatPending || chatInFlight.current) return;
    chatInFlight.current = true;

    try {
      setMessages((prev) => [...prev, userMsg]);

      /*
       * A labelled local answer when no chat API is configured. It is shown as
       * the local engine and never as a model answer.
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
          {
            id: `msg-c-${Date.now()}`,
            timestamp: nowLabel,
            source: 'local',
            room,
            ...replyPayload,
          },
        ]);
        return;
      }

      setChatPending(true);
      const controller = new AbortController();
      chatAbort.current = controller;
      let streamedId: string | null = null;
      let streamedText = '';
      const applyStreamText = (next: string) => {
        streamedText = next;
        if (!streamedId) {
          streamedId = `msg-c-${Date.now()}`;
          const id = streamedId;
          setMessages((prev) => [
            ...prev,
            {
              id,
              sender: 'companion',
              text: next,
              timestamp: nowLabel,
              source: 'model',
              room,
            },
          ]);
          return;
        }
        const id = streamedId;
        setMessages((prev) => prev.map((message) => (message.id === id ? { ...message, text: next } : message)));
      };
      let outcome: ChatOutcome;
      try {
        outcome = await sendChatMessage({
          message: text,
          lang,
          room,
          history,
          conversationId: conversationByRoom.current[room ?? 'general'] ?? null,
          signal: controller.signal,
          onDelta: (delta) => applyStreamText(streamedText + delta),
          onReplace: (replacement) => applyStreamText(replacement),
        });
      } finally {
        if (chatAbort.current === controller) chatAbort.current = null;
        setChatPending(false);
      }

      if (outcome.kind === 'cancelled') {
        setFailedTurn(null);
        if (streamedId) {
          const id = streamedId;
          const settled = streamedText.trim();
          if (settled) {
            setMessages((prev) => prev.map((message) => (message.id === id ? { ...message, text: settled } : message)));
          } else {
            setMessages((prev) => prev.filter((message) => message.id !== id));
          }
        }
        return;
      }

      if (outcome.kind === 'error') {
        const problem = outcome.problem;
        const errorId = streamedId ?? `msg-c-${Date.now()}`;
        if (streamedId) {
          setMessages((prev) =>
            prev.map((message) =>
              message.id === errorId
                ? { ...message, text: problem, source: 'error' }
                : message,
            ),
          );
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: errorId,
              sender: 'companion',
              text: problem,
              timestamp: nowLabel,
              source: 'error',
              room,
            },
          ]);
        }
        /*
         * Only an error that can succeed when sent again offers the retry: a
         * message the Worker refused as too long (422/413) is not retried with
         * the same words, and its own sentence says what to do instead.
         */
        if (outcome.retryable) {
          setFailedTurn({ text, room, errorId });
        } else {
          setFailedTurn(null);
        }
        return;
      }

      setFailedTurn(null);
      if (outcome.kind !== 'local') {
        if ('conversationId' in outcome && outcome.conversationId) {
          conversationByRoom.current[room ?? 'general'] = outcome.conversationId;
        }
        /*
         * A crisis escalation, a governance screen, an identity answer and an
         * injection refusal are the clinic's fixed answers, not the model's
         * words: they are labelled as safety so a visitor never reads a fixed
         * answer as a model answer.
         */
        const source = outcome.kind === 'answer' ? 'model' : 'safety';
        const textOut = 'text' in outcome ? outcome.text : '';
        if (streamedId) {
          const id = streamedId;
          setMessages((prev) =>
            prev.map((message) =>
              message.id === id
                ? { ...message, text: textOut, source, urgent: outcome.kind === 'crisis' }
                : message,
            ),
          );
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-c-${Date.now()}`,
              sender: 'companion',
              text: textOut,
              timestamp: nowLabel,
              source,
              room,
              urgent: outcome.kind === 'crisis',
            },
          ]);
        }
      }
    } finally {
      chatInFlight.current = false;
    }
  };

  /*
   * From a room into the conversation in that room.
   *
   * The room's id is what the API validates and what its protocol is chosen
   * by. The chat is a page of its own, at `#/chat/<roomId>`, so the address bar
   * carries the room and the browser's back button returns to the rooms screen;
   * a starter message can come with it, so the first thing the visitor sees is
   * their own question in the room.
   */
  const handleOpenRoomChat = (roomId: string, starter?: string) => {
    navigate(chatHash(roomId, ROOM_IDS));
    if (starter) void handleSendCompanionMessage(starter, undefined, roomId);
  };

  /** Open the general companion's page, from the Center of Calm. */
  const handleOpenGeneralChat = () => {
    navigate(chatHash(null, ROOM_IDS));
  };

  /** Leave the chat page for the rooms it was opened from. */
  const handleBackFromChat = () => {
    navigate(hashFor('rooms'));
  };

  /** Move the chat page to another room, or to the general companion. */
  const handleSelectChatRoom = (nextRoom: string | null) => {
    navigate(chatHash(nextRoom, ROOM_IDS));
  };

  /**
   * Open one concrete stored conversation from the consultation history, not
   * merely the newest one in its room. Its saved turns replace the room's view
   * and later messages continue the same conversation.
   */
  const handleOpenConsultConversation = (conversation: {
    id: string;
    room: string | null;
  }) => {
    const room = conversation.room ?? null;
    const roomKey = room ?? 'general';
    const sameRoom = activeScreen === 'consult' && (consultRoom ?? null) === room;
    if (!sameRoom) skipAutoRestore.current = roomKey;
    setConsultRoom(room);
    conversationByRoom.current[roomKey] = conversation.id;
    if (!hasLiveChat()) return;
    void (async () => {
      const stored = await listConversationMessages(conversation.id);
      if (!stored.ok) return;
      const restored: ChatMessage[] = (stored.messages ?? [])
        .filter((row) => row && typeof row.text === 'string')
        .map((row) => ({
          id: row.id,
          sender: row.sender === 'user' ? 'user' : 'companion',
          text: row.text,
          timestamp: new Date(row.created_at ?? Date.now()).toLocaleTimeString(
            lang === 'fa' ? 'fa-IR' : [],
            { hour: '2-digit', minute: '2-digit' },
          ),
          source:
            row.sender === 'companion'
              ? row.source === 'model'
                ? 'model'
                : 'safety'
              : undefined,
          room: row.room ?? null,
        }));
      setMessages((prev) => [
        ...prev.filter((message) => message.id === 'msg-welcome'),
        ...restored,
        ...prev.filter(
          (message) => message.id !== 'msg-welcome' && (message.room ?? null) !== room,
        ),
      ]);
    })();
  };

  /**
   * Clear one conversation, after the visitor confirmed it.
   *
   * Only this room's turns are removed and nothing else is touched; the
   * general welcome is the page's own opening line and stays. Nothing was
   * stored anywhere, so there is nothing else to delete.
   */
  function handleResetChat() {
    resetRoomConversation(companionRoom);
  }

  function resetRoomConversation(target: string | null) {
    chatAbort.current?.abort();
    const stored = conversationByRoom.current[target ?? 'general'];
    if (stored && hasLiveChat()) {
      delete conversationByRoom.current[target ?? 'general'];
      void deleteConversation(stored);
    }
    setMessages((prev) =>
      prev.filter(
        (message) => message.id === 'msg-welcome' || (message.room ?? null) !== target,
      ),
    );
    setFailedTurn((prev) => (prev && (prev.room ?? null) === target ? null : prev));
  }

  /** Cancel the answer that is currently streaming; the visitor's message stays. */
  const handleCancelCompanionMessage = useCallback(() => {
    chatAbort.current?.abort();
  }, []);

  useEffect(() => () => chatAbort.current?.abort(), []);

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

  const handleQuickReliefFromPathway = (pathway: ClinicalPathway) => {
    setCompanionContextPathway(pathway);
    setBreathingActive(true);
    navigate(hashFor('today'));
  };

  const handleStartWithCompanion = (pathway: ClinicalPathway) => {
    const localized = localizePathway(pathway, lang);
    setCompanionContextPathway(localized);
    // The general companion's page: this pathway prompt is not a room's.
    navigate(chatHash(null, ROOM_IDS));
    void handleSendCompanionMessage(localized.companionStarterPrompt, localized, null);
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
      navigate(hashFor('pathways'));
    } else if (step.targetScreen === 'community') {
      navigate(hashFor('community'));
    } else if (step.targetScreen === 'rooms') {
      navigate(hashFor('rooms'));
    } else {
      navigate(hashFor('today'));
      if (step.stageNumber === 1) setBreathingActive(true);
    }
  };

  const footerStrings = UI_STRINGS[lang].footer;

  return (
    <div className="spatial-canvas relative min-h-screen text-slate-100 pb-20 lg:pb-12">
      {/*
        Phones cannot keep two live WebGL contexts: the rooms screen needs its
        own, the chat page has the doctor's hologram, and the Hamdeli Network
        renders its own 3D meditation world, so those use the 2D backdrop.
      */}
      {activeScreen === 'rooms' || chatOpen || activeScreen === 'community' || activeScreen === 'consult' || activeScreen === 'trust' || activeScreen === 'clinic' ? (
        <AmbientBackdrop />
      ) : (
        <ImmersiveSanctuary breathing={breathingActive} breathingElapsed={breathingElapsed} />
      )}

      <TopNav
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'fa' : 'en'))}
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        onOpenStoryboard={() => setStoryboardOpen(true)}
      />

      <ReminderBanner
        lang={lang}
        visible={checkIn.bannerVisible}
        onOpen={openCheckIn}
        onDismiss={checkIn.dismissBanner}
      />

      <main
        id="main"
        className={
          !chatOpen && activeScreen === 'community'
            ? 'relative z-10'
            : 'relative z-10 mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
        }
      >
        {chatOpen && (
          <Suspense
            fallback={
              <p
                data-testid="chat-loading"
                role="status"
                className="spatial-glass rounded-3xl p-6 text-sm text-slate-200"
              >
                {lang === 'fa' ? 'در حال آماده‌سازی گفت‌وگو…' : 'Preparing the conversation…'}
              </p>
            }
          >
            <CompanionChatPage
              lang={lang}
              room={companionRoom}
              messages={messages}
              onSendMessage={(text) => void handleSendCompanionMessage(text)}
              onSelectRoom={handleSelectChatRoom}
              onBack={handleBackFromChat}
              onResetRoom={handleResetChat}
              chatPending={chatPending}
              canRetry={failedTurn !== null}
              onRetryChat={handleRetryChat}
              onCancelChat={handleCancelCompanionMessage}
              hasLiveChat={hasLiveChat()}
              onAddScheduleItem={(item) =>
                setScheduleItems((prev) => applyScheduleAction(prev, { type: 'add', ...item }))
              }
            />
          </Suspense>
        )}

        {!chatOpen && activeScreen === 'consult' && (
          <Suspense
            fallback={
              <p data-testid="consult-loading" role="status" className="spatial-glass rounded-3xl p-6 text-sm text-slate-200">
                {lang === 'fa' ? 'در حال آماده‌سازی اتاق مشاوره…' : 'Preparing the consultation room…'}
              </p>
            }
          >
            <ConsultationPage
              lang={lang}
              room={consultRoom}
              messages={messages}
              onSendMessage={(text) => void handleSendCompanionMessage(text, undefined, consultRoom)}
              chatPending={chatPending}
              canRetry={failedTurn !== null}
              onRetry={handleRetryChat}
              onCancelChat={handleCancelCompanionMessage}
              onResetRoom={() => resetRoomConversation(consultRoom)}
              onSelectRoom={setConsultRoom}
              onOpenConversation={handleOpenConsultConversation}
              onBack={() => navigate(hashFor('today'))}
              hasLiveChat={hasLiveChat()}
            />
          </Suspense>
        )}

        {/* The primary anonymous entry: no name, phone or account is asked. */}
        {!chatOpen && activeScreen === 'today' && (
          <div
            data-testid="consult-cta"
            className="spatial-glass mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-sky-200/85">
                {lang === 'fa' ? 'دستیار مشاورهٔ سه‌بعدی' : '3D consultation assistant'}
              </p>
              <h2 className="font-display text-xl font-semibold text-slate-50 sm:text-2xl">
                {lang === 'fa' ? 'شروع گفت‌وگوی محرمانه' : 'Start a private conversation'}
              </h2>
              <p className="text-xs text-slate-400">
                {lang === 'fa'
                  ? 'بدون نیاز به ثبت‌نام، نام یا شماره موبایل شروع کنید.'
                  : 'Start with no sign-up, no name and no phone number.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(hashFor('consult'))}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-sky-200 px-5 text-sm font-semibold text-slate-950 hover:bg-sky-100"
            >
              {lang === 'fa' ? 'شروع گفت‌وگوی محرمانه' : 'Start a private conversation'}
            </button>
          </div>
        )}

        {!chatOpen && activeScreen === 'today' && (
          <div className="mb-6">
            <SanctuaryHero
              lang={lang}
              onStartCheckIn={openCheckIn}
              onStartBreathing={() => setBreathingActive(true)}
            />
          </div>
        )}

        {!chatOpen && activeScreen === 'today' && (
          <CalmHub
            lang={lang}
            checkIn={checkIn}
            onOpenChat={handleOpenGeneralChat}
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
            onStartBreathing={() => setBreathingActive(true)}
          />
        )}

        {!chatOpen && activeScreen === 'pathways' && (
          <PathwaysExplorer
            lang={lang}
            selectedPathwayId={selectedPathwayId}
            onSelectPathway={setSelectedPathwayId}
            onQuickRelief={handleQuickReliefFromPathway}
            onStartWithCompanion={handleStartWithCompanion}
            onSchedulePathwayPractice={handleSchedulePathwayPractice}
          />
        )}

        {!chatOpen && activeScreen === 'community' && (
          <Suspense
            fallback={
              <p
                data-testid="hamdeli-loading"
                role="status"
                className="px-4 py-10 text-center text-sm text-slate-200"
              >
                {lang === 'fa' ? 'در حال آماده‌سازی شبکه همدلی…' : 'Preparing the Hamdeli Network…'}
              </p>
            }
          >
            <HamdeliNetwork />
          </Suspense>
        )}
        {!chatOpen && activeScreen === 'rooms' && (
          <RoomsExperience lang={lang} onOpenChat={handleOpenRoomChat} />
        )}
        {!chatOpen && activeScreen === 'trust' && <TrustCenter lang={lang} />}
        {!chatOpen && activeScreen === 'clinic' && <ClinicRequestsPanel lang={lang} />}
      </main>

      <footer className="relative z-10 mx-auto max-w-[1360px] border-t border-white/10 px-4 py-5 text-xs text-slate-400 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>{footerStrings.tagline}</p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#/trust"
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-white/15"
            >
              <span>{lang === 'fa' ? 'اعتماد و حریم خصوصی' : 'Trust & privacy'}</span>
            </a>
            <a
              href="#/clinic"
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-white/15"
            >
              <span>{lang === 'fa' ? 'درگاه کلینیک' : 'Clinic portal'}</span>
            </a>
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
