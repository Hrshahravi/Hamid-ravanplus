import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { mvAsset } from '../../media';
import {
  ArrowRight,
  Check,
  Edit3,
  Forward,
  Image as ImageIcon,
  Lock,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Phone,
  Pin,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Square,
  Trash2,
  Users,
  Video,
  Wind,
  X,
} from 'lucide-react';
import { faCount, faNum } from '../../fa';
import { canInitiateDirectMessage, isMinorTier } from '../../domain/rules';
import { MEDITATION_WORLDS } from '../../domain/seedData';
import type {
  ChatMessage,
  ConversationThread,
  MeditationWorldId,
  MindverseAppState,
  UserPersona,
} from '../../domain/types';
import { EASE_OPTICAL, SPRING_SPATIAL } from '../../motion/motionEngine';
import { SafeMediaImage } from '../../components/ds/GlassPrimitives';
import {
  GlassButton,
  GlassCard,
  GlassInput,
  GlassMenu,
  GlassModal,
  GlassSurface,
  GlassTab,
} from '../../components/ds/LiquidGlass';

const QUICK_REACTIONS = ['✨', '💛', '🌿', '🙏'] as const;

export const ChatExperience: React.FC<{
  state: MindverseAppState;
  currentUser: UserPersona;
  selectedConvId: string | null;
  onSelectConvId: (id: string | null) => void;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
  onOpenWorld?: (worldId: MeditationWorldId) => void;
}> = ({
  state,
  currentUser,
  selectedConvId,
  onSelectConvId,
  onUpdateState,
  onOpenWorld,
}) => {
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'groups' | 'requests'>('all');
  const [inboxQuery, setInboxQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [safetyAlert, setSafetyAlert] = useState<string | null>(null);

  // Active thread UI state
  const [msgInput, setMsgInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [searchInChatOpen, setSearchInChatOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [callState, setCallState] = useState<{ mode: 'Voice' | 'Video'; peer: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeConv = useMemo(
    () => state.conversations.find((c) => c.id === selectedConvId) ?? null,
    [state.conversations, selectedConvId]
  );

  // Voice note recording timer
  useEffect(() => {
    if (!recordingVoice) {
      setRecordSec(0);
      return;
    }
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recordingVoice]);

  // Auto-stop simulated voice playback
  useEffect(() => {
    if (!playingVoiceId) return;
    const id = window.setTimeout(() => setPlayingVoiceId(null), 3500);
    return () => window.clearTimeout(id);
  }, [playingVoiceId]);

  const filteredConversations = useMemo(() => {
    const q = inboxQuery.trim().toLowerCase();
    return state.conversations.filter((c) => {
      if (state.blockedUserIds.includes(c.participantId)) return false;
      if (inboxFilter === 'unread' && c.unreadCount === 0) return false;
      if (inboxFilter === 'groups' && !c.isGroup) return false;
      if (inboxFilter === 'requests' && !c.isRequest) return false;
      if (inboxFilter === 'all' && c.isRequest) return false;
      if (q) {
        const lastBody = c.messages[c.messages.length - 1]?.body ?? '';
        return (
          c.title.toLowerCase().includes(q) ||
          lastBody.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.conversations, state.blockedUserIds, inboxFilter, inboxQuery]);

  const pinnedMessages = useMemo(
    () => (activeConv?.messages ?? []).filter((m) => m.pinned && !m.deleted),
    [activeConv]
  );

  const visibleMessages = useMemo(() => {
    const msgs = activeConv?.messages ?? [];
    if (!chatSearchQuery.trim()) return msgs;
    const q = chatSearchQuery.trim().toLowerCase();
    return msgs.filter((m) => m.body.toLowerCase().includes(q));
  }, [activeConv, chatSearchQuery]);

  const handleOpenConversation = (conv: ConversationThread) => {
    onSelectConvId(conv.id);
    if (conv.unreadCount > 0) {
      onUpdateState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === conv.id ? { ...c, unreadCount: 0 } : c
        ),
      }));
    }
  };

  const handleStartDirectChat = (target: UserPersona) => {
    const check = canInitiateDirectMessage(
      currentUser.ageTier,
      target.ageTier,
      state.friendIds.includes(target.id)
    );
    if (!check.allowed) {
      setSafetyAlert(check.reason ?? 'پیام مستقیم به‌دلیل پادمان‌های ایمنی سنی محدود است.');
      return;
    }
    setSafetyAlert(null);
    const existing = state.conversations.find((c) => !c.isGroup && c.participantId === target.id);
    if (existing) {
      setNewChatOpen(false);
      handleOpenConversation(existing);
      return;
    }
    const convId = `conv-${Date.now()}`;
    const created: ConversationThread = {
      id: convId,
      title: target.displayName,
      participantId: target.id,
      participantAgeTier: target.ageTier,
      isGroup: false,
      isE2EEEligible: !isMinorTier(currentUser.ageTier) && !isMinorTier(target.ageTier),
      keyFingerprint: 'A4C9 · 8012 · 55F1 · 19D4',
      unreadCount: 0,
      messages: [],
    };
    onUpdateState((prev) => ({
      ...prev,
      conversations: [created, ...prev.conversations],
    }));
    setNewChatOpen(false);
    onSelectConvId(convId);
  };

  const handleSendMessage = (
    overrideKind?: 'text' | 'voice',
    attachment?: ChatMessage['attachment'],
    customBody?: string
  ) => {
    if (!activeConv) return;
    const kind = overrideKind ?? 'text';

    // Handle editing an existing message
    if (editingMsg && kind === 'text' && !attachment) {
      const updatedBody = msgInput.trim();
      if (!updatedBody) return;
      onUpdateState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === editingMsg.id ? { ...m, body: updatedBody, edited: true } : m
                ),
              }
            : c
        ),
      }));
      setEditingMsg(null);
      setMsgInput('');
      return;
    }

    const body =
      customBody ??
      (kind === 'voice'
        ? `یادداشت صوتی (${faNum(Math.max(2, recordSec))} ثانیه)`
        : msgInput.trim());

    if (!body && !attachment) return;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      body: body || attachment?.label || 'پیوست همرسانی‌شده',
      kind,
      durationSec: kind === 'voice' ? Math.max(2, recordSec) : undefined,
      replyToText: replyingTo ? `${replyingTo.senderName}: ${replyingTo.body.slice(0, 64)}` : undefined,
      reactions: [],
      status: 'sent',
      attachment,
      createdAt: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
    };

    onUpdateState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              isRequest: false,
              unreadCount: 0,
              messages: [...c.messages, newMsg],
            }
          : c
      ),
    }));

    setMsgInput('');
    setReplyingTo(null);
    setRecordingVoice(false);
    setAttachMenuOpen(false);

    // Subtle read receipt & brief typing cue
    if (!state.calmMode) {
      window.setTimeout(() => {
        setPeerTyping(true);
        window.setTimeout(() => {
          setPeerTyping(false);
          onUpdateState((prev) => ({
            ...prev,
            conversations: prev.conversations.map((c) =>
              c.id === activeConv.id
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === newMsg.id ? { ...m, status: 'read' } : m
                    ),
                  }
                : c
            ),
          }));
        }, 1200);
      }, 450);
    }

    window.setTimeout(() => {
      // Scroll only the message list: scrollIntoView() would also scroll the
      // window, hiding the chat's own header under RavanPlus's sticky header.
      const end = messagesEndRef.current;
      const list = end?.parentElement;
      if (!list) return;
      list.scrollTo({
        top: list.scrollHeight,
        behavior: state.calmMode ? 'auto' : 'smooth',
      });
    }, 60);
  };

  const handleToggleReaction = (msgId: string, emoji: string) => {
    if (!activeConv) return;
    onUpdateState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              messages: c.messages.map((m) => {
                if (m.id !== msgId) return m;
                const has = m.reactions.includes(emoji);
                return {
                  ...m,
                  reactions: has ? m.reactions.filter((r) => r !== emoji) : [...m.reactions, emoji],
                };
              }),
            }
          : c
      ),
    }));
    setOpenMenuMsgId(null);
  };

  const handleTogglePin = (msgId: string) => {
    if (!activeConv) return;
    onUpdateState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId ? { ...m, pinned: !m.pinned } : m
              ),
            }
          : c
      ),
    }));
    setOpenMenuMsgId(null);
  };

  const handleDeleteMessage = (msgId: string) => {
    if (!activeConv) return;
    onUpdateState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId
                  ? { ...m, deleted: true, body: 'این پیام حذف شد', pinned: false, reactions: [] }
                  : m
              ),
            }
          : c
      ),
    }));
    setOpenMenuMsgId(null);
  };

  const handleForwardToThread = (targetConvId: string) => {
    if (!forwardingMsg) return;
    const fwd: ChatMessage = {
      id: `fwd-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      body: forwardingMsg.body,
      kind: forwardingMsg.kind,
      forwardedFrom: forwardingMsg.senderName,
      attachment: forwardingMsg.attachment,
      reactions: [],
      status: 'sent',
      createdAt: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
    };
    onUpdateState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === targetConvId ? { ...c, messages: [...c.messages, fwd] } : c
      ),
    }));
    setForwardingMsg(null);
    onSelectConvId(targetConvId);
  };

  // =========================================================================
  // SCENE 03 — FULL-SCREEN CONVERSATION CANVAS
  // =========================================================================
  if (activeConv) {
    return (
      <motion.section
        key={`chat-stage-${activeConv.id}`}
        initial={state.calmMode ? { opacity: 0 } : { opacity: 0, scale: 0.985, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: state.calmMode ? 0.12 : 0.28, ease: EASE_OPTICAL }}
        className="flex flex-col h-[calc(100vh-5.5rem)] md:h-[calc(100vh-6.2rem)] max-w-5xl mx-auto"
        data-testid="fullscreen-chat-view"
      >
        <GlassSurface tier="regular" holographic className="flex-1 flex flex-col overflow-hidden p-0">
          {/* Minimal Clean Conversation Header */}
          <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 bg-white/[0.02]">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  onSelectConvId(null);
                  setOpenMenuMsgId(null);
                  setSearchInChatOpen(false);
                }}
                aria-label="بازگشت به صندوق گفت‌وگوها"
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold text-[#030407] shrink-0 bg-gradient-to-br from-[#d6f1ff] to-[#7cc6ee]">
                {activeConv.title
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-semibold truncate">
                    {activeConv.title}
                  </h2>
                  {activeConv.isE2EEEligible && (
                    <Lock className="w-3.5 h-3.5 text-[#6cc4a1] shrink-0" aria-label="آمادهٔ رمزنگاری سرتاسری" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--mv-ink-secondary)] truncate">
                  {peerTyping
                    ? 'در حال نوشتن آرام...'
                    : activeConv.isE2EEEligible
                    ? `رمزنگاری‌شده · ${activeConv.keyFingerprint ?? ''}`
                    : 'حلقهٔ گروهی با نظارت'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setSearchInChatOpen((v) => !v)}
                aria-label="جستجو در گفت‌وگو"
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCallState({ mode: 'Voice', peer: activeConv.title })}
                aria-label="شروع تماس صوتی"
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCallState({ mode: 'Video', peer: activeConv.title })}
                aria-label="شروع تماس تصویری"
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search-in-chat drawer */}
          {searchInChatOpen && (
            <div className="px-4 sm:px-6 py-2.5 flex items-center gap-2 bg-black/[0.03] dark:bg-white/[0.04]">
              <Search className="w-3.5 h-3.5 text-[var(--mv-ink-secondary)]" aria-hidden="true" />
              <input
                type="text"
                value={chatSearchQuery}
                onChange={(e) => setChatSearchQuery(e.target.value)}
                placeholder="جستجوی پیام‌ها در این گفت‌وگو..."
                aria-label="فیلتر پیام‌های این گفت‌وگو"
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
              {chatSearchQuery && (
                <button
                  type="button"
                  onClick={() => setChatSearchQuery('')}
                  className="text-xs text-[var(--mv-ink-secondary)] hover:underline cursor-pointer"
                >
                  پاک کردن
                </button>
              )}
            </div>
          )}

          {/* Pinned Message Strip */}
          {pinnedMessages.length > 0 && (
            <div className="px-4 sm:px-6 py-2 flex items-center justify-between gap-3 bg-[#7cc6ee]/10 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-[#e9b86b] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong>سنجاق‌شده:</strong> {pinnedMessages[0].body}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleTogglePin(pinnedMessages[0].id)}
                className="text-[11px] text-[var(--mv-ink-secondary)] hover:underline shrink-0 cursor-pointer"
              >
                برداشتن سنجاق
              </button>
            </div>
          )}

          {/* Audio / Video Call Overlay */}
          {callState && (
            <div className="mx-4 sm:mx-6 mt-3 p-4 rounded-2xl bg-[#7cc6ee]/15 flex items-center justify-between gap-4">
              <div className="text-xs space-y-0.5">
                <div className="font-semibold">
                  تماس {callState.mode === 'Voice' ? 'صوتی' : 'تصویری'} پناهگاه · {callState.peer}
                </div>
                <div className="text-[var(--mv-ink-secondary)]">
                  اتاق پیش‌نمایش فعال است (نشانه‌دهی رسانهٔ رمزنگاری‌شده آماده) — این تماس شبیه‌سازی‌شده است
                  و میکروفون یا دوربینی روشن نمی‌شود.
                </div>
              </div>
              <GlassButton size="sm" variant="danger" onClick={() => setCallState(null)}>
                پایان تماس
              </GlassButton>
            </div>
          )}

          {/* Scrollable Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3.5 mv-scroll-clean">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                <p className="text-sm font-medium">
                  {chatSearchQuery
                    ? 'پیامی با این جستجو پیدا نشد'
                    : `گفت‌وگوی آرام را با ${activeConv.title} آغاز کنید`}
                </p>
                <p className="text-xs text-[var(--mv-ink-secondary)]">
                  روی هر پیام یا نماد منوی آن بزنید تا واکنش، پاسخ، بازفرستادن، ویرایش یا سنجاق کنید.
                </p>
              </div>
            ) : (
              visibleMessages.map((m) => {
                const isSelf = m.senderId === currentUser.id;
                const menuOpen = openMenuMsgId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`group relative flex flex-col ${menuOpen ? 'z-30' : 'z-0'} ${
                      isSelf ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="relative max-w-[85%] sm:max-w-[70%]">
                      {/* Message Bubble */}
                      <div
                        className={`rounded-3xl px-4 py-3 text-sm space-y-1.5 transition ${
                          m.deleted
                            ? 'bg-black/[0.04] dark:bg-white/[0.04] italic text-[var(--mv-ink-secondary)]'
                            : isSelf
                            ? 'bg-[#1a5b92]/15 dark:bg-[#7cc6ee]/18 text-[var(--mv-ink-primary)]'
                            : 'bg-white/75 dark:bg-white/[0.07] text-[var(--mv-ink-primary)]'
                        }`}
                      >
                        {m.forwardedFrom && !m.deleted && (
                          <div className="text-[11px] text-[var(--mv-ink-secondary)] flex items-center gap-1">
                            <Forward className="w-3 h-3" aria-hidden="true" />
                            <span>بازفرستاده‌شده از {m.forwardedFrom}</span>
                          </div>
                        )}

                        {m.replyToText && !m.deleted && (
                          <div className="text-[11px] text-[var(--mv-ink-secondary)] bg-black/5 dark:bg-white/5 rounded-xl px-2.5 py-1.5">
                            {m.replyToText}
                          </div>
                        )}

                        {!isSelf && activeConv.isGroup && (
                          <div className="text-[11px] font-medium text-[#1a5b92] dark:text-[#7cc6ee]">
                            {m.senderName}
                          </div>
                        )}

                        {/* Attachment */}
                        {m.attachment && !m.deleted && (
                          <div className="rounded-2xl overflow-hidden bg-black/10 dark:bg-black/30 my-1">
                            {m.attachment.kind === 'image' && m.attachment.imageUrl && (
                              <SafeMediaImage
                                src={m.attachment.imageUrl}
                                alt={m.attachment.label}
                                className="w-full max-h-52 object-cover"
                              />
                            )}
                            {m.attachment.kind === 'meditation' && m.attachment.worldId && (
                              <div className="p-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs">
                                  <Wind className="w-4 h-4 text-[#6cc4a1]" aria-hidden="true" />
                                  <span className="font-medium">{m.attachment.label}</span>
                                </div>
                                {onOpenWorld && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenWorld(m.attachment!.worldId!)}
                                    className="text-xs font-medium text-[#2b7cb8] dark:text-[#7cc6ee] hover:underline cursor-pointer"
                                  >
                                    باز کردن
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Voice Note Waveform */}
                        {m.kind === 'voice' && !m.deleted ? (
                          <div className="flex items-center gap-3 py-1">
                            <button
                              type="button"
                              aria-label={playingVoiceId === m.id ? 'توقف یادداشت صوتی' : 'پخش یادداشت صوتی'}
                              onClick={() =>
                                setPlayingVoiceId((cur) => (cur === m.id ? null : m.id))
                              }
                              className="w-8 h-8 rounded-full bg-[#1a5b92] dark:bg-[#d6f1ff] text-white dark:text-[#030407] flex items-center justify-center cursor-pointer shrink-0"
                            >
                              {playingVoiceId === m.id ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 ms-0.5 rtl:-scale-x-100" />
                              )}
                            </button>
                            <div className="flex items-center gap-1 h-5">
                              {[6, 12, 16, 10, 18, 12, 8, 15, 11, 7].map((h, idx) => (
                                <span
                                  key={idx}
                                  className={`w-1 rounded-full transition-all ${
                                    playingVoiceId === m.id
                                      ? 'bg-[#6cc4a1]'
                                      : 'bg-current opacity-40'
                                  }`}
                                  style={{ height: `${h}px` }}
                                />
                              ))}
                            </div>
                            <span className="font-mono-tabular text-[11px] text-[var(--mv-ink-secondary)]">
                              {faNum(`0:${String(m.durationSec ?? 12).padStart(2, '0')}`)}
                            </span>
                          </div>
                        ) : (
                          <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                        )}

                        <div className="flex items-center justify-end gap-2 text-[10px] text-[var(--mv-ink-secondary)] pt-0.5">
                          {m.pinned && <Pin className="w-2.5 h-2.5 text-[#e9b86b]" />}
                          {m.edited && !m.deleted && <span>(ویرایش‌شده)</span>}
                          <span>{m.createdAt}</span>
                          {isSelf && !m.deleted && (
                            <span className="text-[#1a5b92] dark:text-[#7cc6ee]">
                              {m.status === 'read' ? 'خوانده شد' : 'فرستاده شد'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Reactions row */}
                      {m.reactions.length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1 ${isSelf ? 'justify-end' : 'justify-start'}`}>
                          {m.reactions.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => handleToggleReaction(m.id, r)}
                              aria-pressed={true}
                              className="px-2 py-0.5 rounded-full text-xs mv-glass-thin cursor-pointer"
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Progressive Disclosure Trigger (only reveals full actions on click) */}
                      {!m.deleted && (
                        <div
                          className={`absolute top-1.5 ${
                            isSelf ? '-start-9' : '-end-9'
                          } ${menuOpen ? 'opacity-100' : 'opacity-65 sm:opacity-35 sm:group-hover:opacity-100 focus-within:opacity-100'} transition-opacity`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuMsgId((cur) => (cur === m.id ? null : m.id))
                            }
                            aria-label={`کنش‌های پیام ${m.senderName}`}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 text-[var(--mv-ink-secondary)] cursor-pointer"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          <GlassMenu
                            open={menuOpen}
                            onClose={() => setOpenMenuMsgId(null)}
                            align={isSelf ? 'right' : 'left'}
                          >
                            <div className="space-y-1 text-xs">
                              <div className="flex items-center justify-between px-1.5 py-1">
                                {QUICK_REACTIONS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => handleToggleReaction(m.id, emoji)}
                                    className="w-8 h-8 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-sm cursor-pointer"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo(m);
                                  setEditingMsg(null);
                                  setOpenMenuMsgId(null);
                                  inputRef.current?.focus();
                                }}
                                className="w-full px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 text-start cursor-pointer"
                              >
                                <Reply className="w-3.5 h-3.5 rtl:-scale-x-100" />
                                پاسخ
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setForwardingMsg(m);
                                  setOpenMenuMsgId(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 text-start cursor-pointer"
                              >
                                <Forward className="w-3.5 h-3.5 rtl:-scale-x-100" />
                                بازفرستادن
                              </button>

                              <button
                                type="button"
                                onClick={() => handleTogglePin(m.id)}
                                className="w-full px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 text-start cursor-pointer"
                              >
                                <Pin className="w-3.5 h-3.5" />
                                {m.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
                              </button>

                              {isSelf && m.kind === 'text' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsg(m);
                                    setReplyingTo(null);
                                    setMsgInput(m.body);
                                    setOpenMenuMsgId(null);
                                    inputRef.current?.focus();
                                  }}
                                  className="w-full px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-2 text-start cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  ویرایش
                                </button>
                              )}

                              {isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(m.id)}
                                  className="w-full px-3 py-2 rounded-xl hover:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center gap-2 text-start cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  حذف
                                </button>
                              )}
                            </div>
                          </GlassMenu>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {peerTyping && (
              <div className="flex items-start">
                <div className="rounded-3xl px-4 py-2.5 bg-white/75 dark:bg-white/[0.07] text-xs text-[var(--mv-ink-secondary)]">
                  {activeConv.title.split(' ')[0]} در حال نوشتن…
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Minimal Uncluttered 1-Input Composer */}
          <div className="p-3 sm:px-5 sm:py-3.5 bg-white/[0.02] space-y-2 relative">
            {(replyingTo || editingMsg) && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-2xl bg-[#7cc6ee]/12 text-xs">
                <span className="truncate">
                  {editingMsg
                    ? `در حال ویرایش: «${editingMsg.body}»`
                    : `پاسخ به ${replyingTo?.senderName}: «${replyingTo?.body}»`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo(null);
                    setEditingMsg(null);
                    if (editingMsg) setMsgInput('');
                  }}
                  aria-label="لغو پاسخ یا ویرایش"
                  className="p-1 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {attachMenuOpen && (
              <GlassSurface tier="thick" className="p-2.5 rounded-2xl flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleSendMessage(
                      'text',
                      {
                        kind: 'image',
                        label: 'بازتاب پناهگاه عصرگاهی',
                        imageUrl: mvAsset('/src/assets/images/community_sanctuary_circle_1796747813696.jpg'),
                      },
                      'هم‌رسانی یک تصویر آرام'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#7cc6ee]" />
                  هم‌رسانی عکس
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSendMessage(
                      'text',
                      {
                        kind: 'meditation',
                        label: `${MEDITATION_WORLDS[0].name} · ۵ دقیقه`,
                        worldId: 'aurora',
                      },
                      `بیا با هم در ${MEDITATION_WORLDS[0].name} نفس بکشیم`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Wind className="w-3.5 h-3.5 text-[#6cc4a1]" />
                  دعوت به مراقبهٔ سه‌بعدی
                </button>
              </GlassSurface>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                aria-label="باز کردن منوی پیوست‌ها"
                className="min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 text-[var(--mv-ink-secondary)] transition cursor-pointer shrink-0"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {recordingVoice ? (
                <div className="flex-1 flex items-center justify-between px-4 py-2 rounded-full bg-rose-500/15 text-xs">
                  <span className="font-mono-tabular text-rose-500 dark:text-rose-300 font-medium">
                    ضبط یادداشت صوتی · {faNum(`0:${String(recordSec).padStart(2, '0')}`)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRecordingVoice(false)}
                      className="text-[var(--mv-ink-secondary)] hover:underline cursor-pointer"
                    >
                      لغو
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendMessage('voice')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1a5b92] dark:bg-[#d6f1ff] text-white dark:text-[#030407] font-medium cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      ارسال یادداشت
                    </button>
                  </div>
                </div>
              ) : (
                <input
                  ref={inputRef}
                  type="text"
                  value={msgInput}
                  onChange={(e) => setMsgInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendMessage('text');
                  }}
                  placeholder="پیام آرامی بنویسید..."
                  aria-label="نویسندهٔ پیام"
                  className="flex-1 rounded-full px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#7cc6ee]/50"
                />
              )}

              {!recordingVoice && (
                msgInput.trim() ? (
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SPATIAL}
                    type="button"
                    onClick={() => handleSendMessage('text')}
                    aria-label={editingMsg ? 'ذخیرهٔ ویرایش پیام' : 'ارسال پیام'}
                    className="min-h-[42px] min-w-[42px] rounded-full bg-[#1a5b92] dark:bg-[#d6f1ff] text-white dark:text-[#030407] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {editingMsg ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4 rtl:-scale-x-100" />}
                  </motion.button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRecordingVoice(true)}
                    aria-label="ضبط یادداشت صوتی"
                    className="min-h-[42px] min-w-[42px] rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[var(--mv-ink-secondary)] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )
              )}
            </div>
          </div>
        </GlassSurface>

        {/* Forward Message Thread Picker Modal */}
        <GlassModal
          open={Boolean(forwardingMsg)}
          onClose={() => setForwardingMsg(null)}
          title="بازفرستادن پیام"
          maxWidthClass="max-w-md"
        >
          <div className="space-y-2">
            {state.conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleForwardToThread(c.id)}
                className="w-full text-start p-3 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-between gap-3 text-sm cursor-pointer"
              >
                <span className="font-medium">{c.title}</span>
                <span className="text-xs text-[#2b7cb8] dark:text-[#7cc6ee]">ارسال</span>
              </button>
            ))}
          </div>
        </GlassModal>
      </motion.section>
    );
  }

  // =========================================================================
  // SCENE 02B — CONVERSATIONS INBOX
  // =========================================================================
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GlassTab
          layoutId="chat-inbox-filter"
          value={inboxFilter}
          onChange={setInboxFilter}
          items={[
            { id: 'all', label: 'همه' },
            {
              id: 'unread',
              label: 'خوانده‌نشده',
              count: state.conversations.filter((c) => c.unreadCount > 0 && !c.isRequest).length,
            },
            { id: 'groups', label: 'گروه‌ها' },
            {
              id: 'requests',
              label: 'درخواست‌ها',
              count: state.conversations.filter((c) => c.isRequest).length,
            },
          ]}
        />

        <GlassButton size="sm" variant="primary" onClick={() => setNewChatOpen(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          پیام تازه
        </GlassButton>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-[var(--mv-ink-secondary)] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <GlassInput
          value={inboxQuery}
          onChange={(e) => setInboxQuery(e.target.value)}
          placeholder="جستجوی گفت‌وگوها..."
          aria-label="جستجوی گفت‌وگوها"
          className="ps-11"
        />
      </div>

      <GlassCard className="p-2 sm:p-3 space-y-1">
        {filteredConversations.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--mv-ink-secondary)]">
            گفت‌وگویی در این نما نیست.
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const lastMsg = conv.messages[conv.messages.length - 1];
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => handleOpenConversation(conv)}
                className="w-full text-start p-3.5 rounded-2xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition flex items-center justify-between gap-4 cursor-pointer min-h-[72px]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-semibold text-[#030407] shrink-0 bg-gradient-to-br from-[#d6f1ff] to-[#7cc6ee]">
                    {conv.isGroup ? (
                      <Users className="w-4 h-4" />
                    ) : (
                      conv.title
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm truncate">{conv.title}</span>
                      {conv.isE2EEEligible && (
                        <Lock className="w-3 h-3 text-[#6cc4a1] shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <p className="text-xs text-[var(--mv-ink-secondary)] truncate mt-0.5">
                      {lastMsg ? lastMsg.body : 'شروع یک گفت‌وگوی آرام'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0 text-xs">
                  <span className="text-[11px] text-[var(--mv-ink-secondary)]">
                    {lastMsg?.createdAt ?? ''}
                  </span>
                  {conv.unreadCount > 0 && (
                    <span className="font-mono-tabular px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#1a5b92] text-white dark:bg-[#d6f1ff] dark:text-[#030407]">
                      {faCount(conv.unreadCount)}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </GlassCard>

      <GlassModal
        open={newChatOpen}
        onClose={() => {
          setNewChatOpen(false);
          setSafetyAlert(null);
        }}
        title="شروع گفت‌وگو"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          {safetyAlert && (
            <div className="p-3 rounded-2xl bg-amber-500/15 text-xs text-amber-800 dark:text-amber-200">
              {safetyAlert}
            </div>
          )}
          {state.users
            .filter((u) => u.id !== currentUser.id && !state.blockedUserIds.includes(u.id))
            .map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => handleStartDirectChat(u)}
                className="w-full text-start p-3 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium">{u.displayName}</div>
                  <div className="text-xs text-[var(--mv-ink-secondary)]">
                    <span dir="ltr">@{u.handle}</span> · {u.languages.join('، ')}
                  </div>
                </div>
                <span className="text-xs font-medium text-[#1a5b92] dark:text-[#7cc6ee]">
                  باز کردن
                </span>
              </button>
            ))}
        </div>
      </GlassModal>
    </div>
  );
};
