import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CalendarPlus,
  Feather,
  MessageCircleHeart,
  Mic,
  MicOff,
  Moon,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ROOMS, roomById } from '../three/rooms/roomsData';
import {
  consultantForRoom,
  consultantName,
  consultantSpecialty,
  consultantStarters,
} from '../data/consultants';
import { UI_STRINGS } from '../i18n/translations';
import { noorWelcome } from '../data/noorGreeting';
import type { ChatMessage, LocaleCode } from '../types/mindsync';
import { DoctorHologram, type HologramState } from '../three/doctor/DoctorHologram';
import { useSpeechVoice } from '../voice/useSpeechVoice';
import { missingVoiceNote, voiceProblem } from '../voice/persianVoice';
import { expressionForTurn } from '../voice/avatarExpression';
import { VoicePicker } from './VoicePicker';
import { VoiceQaPanel } from './VoiceQaPanel';
import { GoogleAccountPill } from './GoogleAccountPill';

/*
 * The companion's own page.
 *
 * The chat is no longer a panel inside the Center of Calm: each room opens this
 * dedicated page at `#/chat/<roomId>`, the general companion is `#/chat`, and
 * the address bar carries the room so the browser's back button, a refresh and
 * a shared link all land in the same conversation.
 *
 * One conversation is kept per room, so a room's history never answers in
 * another room. Voice and text share that same history: what is spoken is sent
 * as the visitor's message and its answer is read aloud from the same thread.
 */

interface CalmHubQuickFeel {
  id: string;
  label: string;
  promptFa: string;
  promptEn: string;
}

interface CompanionChatPageProps {
  lang: LocaleCode;
  /** The room this conversation belongs to, or null for the general companion. */
  room: string | null;
  /** Every message of the session; this page shows the ones of its room. */
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onSelectRoom: (room: string | null) => void;
  onBack: () => void;
  onResetRoom: () => void;
  chatPending: boolean;
  canRetry: boolean;
  onRetryChat: () => void;
  onCancelChat?: () => void;
  /** True when a chat API is configured; the local engine answers otherwise. */
  hasLiveChat: boolean;
  onAddScheduleItem?: (item: {
    title: string;
    timeSlot: string;
    cadence: string;
    category: 'Breathing' | 'Reflection' | 'Check-In' | 'Routine';
    source: 'ai-agent';
    status: 'accepted';
  }) => void;
}

const QUICK_FEEL_ICONS = [Wind, Brain, Moon, Feather];

export function CompanionChatPage({
  lang,
  room,
  messages,
  onSendMessage,
  onSelectRoom,
  onBack,
  onResetRoom,
  chatPending,
  canRetry,
  onRetryChat,
  onCancelChat,
  hasLiveChat,
  onAddScheduleItem,
}: CompanionChatPageProps) {
  const fa = lang === 'fa';
  const dict = UI_STRINGS[lang];
  const t = dict.calmHub;

  const roomDef = room ? roomById(room) : null;
  const consultant = room ? consultantForRoom(room) : null;

  const [draft, setDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const streamRef = useRef<HTMLDivElement>(null);
  const [qaRequested] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get('qa') === 'voice';
    } catch {
      return false;
    }
  });
  const [qaOpen, setQaOpen] = useState(qaRequested);

  const voice = useSpeechVoice(lang, { qa: qaRequested });
  const { speak, synthesisSupported, stopSpeaking, stopListening, startListening, clearProblem } =
    voice;
  const [voiceOut, setVoiceOut] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  /** The answer already read aloud, so one answer is never read twice. */
  const spokenId = useRef<string | null>(null);
  /** The pending state seen by the microphone's callback, not a stale render. */
  const pendingRef = useRef(chatPending);
  pendingRef.current = chatPending;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const voiceOutRef = useRef(voiceOut);
  voiceOutRef.current = voiceOut;
  const autoListenRef = useRef<() => void>(() => {});

  const visible = useMemo(() => {
    const here = messages.filter((message) => (message.room ?? null) === room);
    // The general welcome belongs to the general companion only.
    return room === null ? here : here.filter((message) => message.id !== 'msg-welcome');
  }, [messages, room]);

  const lastAnswer = useMemo(() => {
    for (let index = visible.length - 1; index >= 0; index -= 1) {
      const message = visible[index];
      if (message.sender === 'companion' && message.source !== 'error') return message;
    }
    return null;
  }, [visible]);
  const lastAnswerId = lastAnswer?.id ?? null;
  const lastAnswerText = lastAnswer
    ? lastAnswer.id === 'msg-welcome'
      ? noorWelcome(lang)
      : lastAnswer.text
    : '';

  const title = roomDef
    ? fa
      ? roomDef.nameFa
      : roomDef.nameEn
    : t.companionHeading;
  const aiName = consultant
    ? consultantName(consultant, lang)
    : fa
      ? 'نور'
      : 'Noor';
  const specialty = consultant ? consultantSpecialty(consultant, lang) : null;
  const availability = hasLiveChat
    ? fa
      ? 'متصل — پاسخ از مدل'
      : 'Online — answers from the model'
    : fa
      ? 'آفلاین — هوش مصنوعی متصل نیست'
      : 'Offline — AI not connected';

  const hologramState: HologramState =
    voice.listening || voice.requestingPermission
      ? 'listening'
      : chatPending
      ? 'thinking'
      : voice.speaking
        ? 'speaking'
        : 'idle';

  // The face follows the turn: empathetic in grief, calm in anxiety, focused
  // for an exercise, a quiet smile for progress and attentive while listening.
  const avatarExpression = useMemo(
    () => expressionForTurn({ text: lastAnswerText, room, state: hologramState }),
    [lastAnswerText, room, hologramState],
  );

  // The newest answer is the one read aloud, once, when it arrives.
  useEffect(() => {
    if (!voiceOut || !lastAnswerId) return;
    if (spokenId.current === lastAnswerId) return;
    spokenId.current = lastAnswerId;
    if (voice.canSpeak && lastAnswerText) {
      speak(lastAnswerText, { onEnd: () => autoListenRef.current() });
    }
  }, [voiceOut, lastAnswerId, lastAnswerText, voice.canSpeak, speak]);

  // While the answer is in flight the speaker and the microphone are closed.
  useEffect(() => {
    if (!chatPending) return;
    stopSpeaking();
    stopListening();
  }, [chatPending, stopSpeaking, stopListening]);

  // Switching room is not a new answer: the room's older turns stay unspoken.
  useEffect(() => {
    spokenId.current = lastAnswerId;
    stopSpeaking();
    stopListening();
    clearProblem();
    setConfirmReset(false);
    setDraft('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  useEffect(() => {
    const el = streamRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [visible.length, chatPending]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || chatPending || pendingRef.current) return;
    // The send tap unlocks mobile audio for the answer that arrives later.
    voice.primeVoice();
    // A sent message interrupts whatever the speaker or microphone was doing.
    stopSpeaking();
    stopListening();
    clearProblem();
    onSendMessage(text);
  };

  const handleSubmitDraft = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || chatPending) return;
    send(draft);
    setDraft('');
  };

  /** Enter sends, Shift+Enter starts a new line, and a composing IME never sends. */
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!draft.trim() || chatPending) return;
    send(draft);
    setDraft('');
  };

  const beginListening = () => {
    clearProblem();
    startListening((heard) => {
      const text = heard.trim();
      if (!text || pendingRef.current) return;
      setDraft('');
      send(text);
    });
  };

  const handleMic = () => {
    if (chatPending) return;
    if (voice.listening || voice.requestingPermission) {
      stopListening();
      return;
    }
    beginListening();
  };

  /*
   * Hands-free: after Noor finishes speaking her answer, the microphone opens
   * again for the next reply. It is opt-in and only runs while reading aloud is
   * on; a manual stop or a new message closes it.
   */
  autoListenRef.current = () => {
    if (!handsFreeRef.current || !voiceOutRef.current || pendingRef.current) return;
    if (!voice.recognitionSupported || voice.listening || voice.requestingPermission) return;
    beginListening();
  };

  const handleToggleHandsFree = () => {
    voice.primeVoice();
    const next = !handsFree;
    setHandsFree(next);
    if (next && !voiceOut && voice.canSpeak) {
      spokenId.current = null;
      setVoiceOut(true);
    }
  };

  const handleToggleVoiceOut = () => {
    voice.primeVoice();
    if (voiceOut) {
      stopSpeaking();
      setVoiceOut(false);
      return;
    }
    // A device with no Persian voice and no server voice does not read it in another language.
    if (!voice.canSpeak) return;
    setVoiceOut(true);
    // Turning the speaker on reads the answer already on screen.
    spokenId.current = null;
  };

  const handleConfirmReset = () => {
    setConfirmReset(false);
    stopSpeaking();
    stopListening();
    clearProblem();
    spokenId.current = null;
    setDraft('');
    onResetRoom();
  };

  const voiceStatus = voice.problem
    ? voice.problem
    : voice.requestingPermission
      ? fa
        ? 'در حال دریافت مجوز میکروفون… لطفاً اجازه دهید.'
        : 'Asking for microphone permission… please allow it.'
      : voice.interim
        ? fa
          ? `شنیده شد: ${voice.interim}`
          : `Heard: ${voice.interim}`
        : voice.ttsProblem
          ? voice.ttsProblem
          : voice.missingVoice
            ? missingVoiceNote(lang)
            : !voice.recognitionSupported
              ? voiceProblem('unsupported', lang)
              : voice.listening
                ? fa
                  ? 'میکروفون باز است؛ آرام صحبت کنید.'
                  : 'The microphone is open; speak slowly.'
                : fa
                  ? 'میکروفون و خواندن با صدا فقط روی همین دستگاه کار میکنند و هر زمان میشود خاموششان کرد.'
                  : 'The microphone and the spoken answers work on this device alone, and either can be turned off at any time.';

  const sourceLabelFor = (msg: ChatMessage): string | null => {
    if (msg.sender !== 'companion' || !msg.source) return null;
    if (msg.source === 'model') return fa ? 'پاسخ از مدل' : 'Model answer';
    if (msg.source === 'error') return fa ? 'خطا — پاسخ مدل دریافت نشد' : 'Error — no model answer';
    if (msg.source === 'safety')
      return fa ? 'پاسخ ایمنی کلینیک — ارجاع به انسان' : 'Clinic safety answer — a human referral';
    return fa ? 'موتور محلی — هوش مصنوعی متصل نیست' : 'Local engine — AI not connected';
  };

  const starters = consultant ? consultantStarters(consultant, lang) : [];

  return (
    <section
      aria-labelledby="companion-chat-title"
      data-testid="companion-chat-page"
      className="space-y-4"
    >
      {/* The page's own header: back, the room and its companion, reset. */}
      <header className="spatial-glass flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              data-testid="chat-back"
              aria-label={fa ? 'بازگشت به اتاق‌ها' : 'Back to the rooms'}
              className="liquid-pill inline-flex h-10 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
            >
              {fa ? (
                <ArrowRight aria-hidden="true" className="h-4 w-4 text-sky-300" />
              ) : (
                <ArrowLeft aria-hidden="true" className="h-4 w-4 text-sky-300" />
              )}
              <span className="hidden sm:inline">{fa ? 'اتاق‌ها' : 'Rooms'}</span>
            </button>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-medium text-sky-200">
                {roomDef
                  ? fa
                    ? 'گفت‌وگوی اتاق کلینیک'
                    : 'Clinic room conversation'
                  : fa
                    ? 'گفت‌وگوی همراه عمومی'
                    : 'General companion conversation'}
              </p>
              <h1
                id="companion-chat-title"
                data-testid="chat-room-title"
                className="font-display text-base font-semibold leading-snug text-slate-50 sm:text-lg"
              >
                {title}
              </h1>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
                <span data-testid="chat-ai-name" className="font-medium text-slate-100">
                  {fa ? `هوش مصنوعی · ${aiName}` : `AI · ${aiName}`}
                </span>
                {specialty && (
                  <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-slate-300">
                    {specialty}
                  </span>
                )}
              </p>
              <p
                data-testid="chat-availability"
                className={`text-[11px] ${hasLiveChat ? 'text-emerald-200' : 'text-amber-200'}`}
              >
                {availability}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Optional Google sign-in: anonymous use stays the default. */}
            <GoogleAccountPill lang={lang} />
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={chatPending}
              data-testid="chat-reset"
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{fa ? 'گفت‌وگوی تازه' : 'Start over'}</span>
            </button>
          </div>
        </div>

        {confirmReset && (
          <div
            role="dialog"
            aria-label={fa ? 'پاک کردن تاریخچه گفت‌وگو' : 'Clear this conversation'}
            data-testid="chat-reset-confirm"
            className="space-y-2.5 rounded-2xl border border-rose-300/35 bg-rose-400/10 p-3.5"
          >
            <p className="text-xs leading-relaxed text-rose-50">
              {fa
                ? 'تاریخچه همین گفت‌وگو از صفحه پاک شود؟ گفت‌وگوها جایی ذخیره نمی‌شوند، بنابراین این پاک‌کردن برگشت‌پذیر نیست.'
                : 'Clear this conversation from the page? Conversations are not stored anywhere, so this cannot be undone.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConfirmReset}
                data-testid="chat-reset-confirm-button"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-rose-200 px-3 text-xs font-semibold text-slate-950 hover:bg-white"
              >
                {fa ? 'پاک کردن گفت‌وگو' : 'Clear conversation'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                data-testid="chat-reset-cancel"
                className="liquid-pill inline-flex min-h-[40px] items-center rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
              >
                {fa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* The companion's 3D face, the room chooser and the voice controls. */}
        <div className="space-y-3 lg:col-span-5 xl:col-span-4">
          <DoctorHologram
            lang={lang}
            state={hologramState}
            viseme={voice.viseme}
            expression={avatarExpression}
            accentHex={roomDef?.accentHex ?? '#8ee7e1'}
            name={aiName}
          />

          <div className="spatial-glass space-y-2 rounded-3xl p-4">
            <p className="text-xs font-medium text-slate-200">
              {fa ? 'اتاق گفت‌وگو' : 'Conversation room'}
            </p>
            <div
              id="chat-room-picker"
              role="group"
              aria-label={fa ? 'اتاق گفت‌وگو' : 'Conversation room'}
              data-testid="companion-room"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                aria-pressed={room === null}
                onClick={() => onSelectRoom(null)}
                className={`min-h-[36px] rounded-xl px-2.5 text-[11px] ${
                  room === null ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-300'
                }`}
              >
                {fa ? 'همراه عمومی' : 'General'}
              </button>
              {ROOMS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={room === entry.id}
                  onClick={() => onSelectRoom(entry.id)}
                  data-testid={`chat-room-${entry.id}`}
                  className={`min-h-[36px] rounded-xl px-2.5 text-[11px] ${
                    room === entry.id ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-300'
                  }`}
                >
                  {fa ? entry.nameFa : entry.nameEn}
                </button>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {fa
                ? 'هر اتاق گفت‌وگوی خودش را دارد؛ پیام‌های یک اتاق در اتاق دیگر خوانده نمی‌شوند.'
                : 'Every room keeps its own conversation; one room’s messages are never answered in another.'}
            </p>
          </div>

          <div className="spatial-glass space-y-2 rounded-3xl p-4">
            <p className="text-xs font-medium text-slate-200">
              {fa ? 'صدا و نوشتار' : 'Voice and text'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleToggleVoiceOut}
                disabled={!voice.canSpeak}
                aria-pressed={voiceOut}
                data-testid="voice-output"
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium ${
                  voiceOut
                    ? 'border border-emerald-300/50 bg-emerald-300/15 text-emerald-100'
                    : 'liquid-pill text-slate-200 hover:bg-white/15'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {voiceOut ? (
                  <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>
                  {voiceOut
                    ? fa
                      ? 'خواندن پاسخ‌ها روشن است'
                      : 'Read answers aloud: on'
                    : fa
                      ? 'خواندن پاسخ‌ها با صدا'
                      : 'Read answers aloud'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleToggleHandsFree}
                disabled={!voice.recognitionSupported || !voice.canSpeak}
                aria-pressed={handsFree}
                data-testid="voice-hands-free"
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium ${
                  handsFree
                    ? 'border border-sky-300/50 bg-sky-300/15 text-sky-100'
                    : 'liquid-pill text-slate-200 hover:bg-white/15'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Mic aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {handsFree
                    ? fa
                      ? 'شنیدن خودکار پس از پاسخ: روشن'
                      : 'Auto-listen after answers: on'
                    : fa
                      ? 'شنیدن خودکار پس از پاسخ'
                      : 'Listen automatically after answers'}
                </span>
              </button>
            </div>
            <VoicePicker lang={lang} voice={voice} />
            <p className="text-[11px] leading-relaxed text-slate-400">
              {fa
                ? 'صدا فقط از مرورگر همین دستگاه استفاده می‌کند؛ گفتار به سرویس دیگری فرستاده نمی‌شود. پاسخ‌ها همان پاسخ‌های گفت‌وگوی متنی‌اند.'
                : 'Voice uses only this device’s browser; speech is not sent to another service. Answers are the same as in the text conversation.'}
            </p>
          </div>
        </div>

        {/* The conversation itself. */}
        <section
          aria-label={t.companionHeading}
          className="spatial-glass flex min-h-[420px] flex-col gap-3 rounded-3xl p-4 sm:p-5 lg:col-span-7 xl:col-span-8"
        >
          <div
            ref={streamRef}
            role="log"
            aria-live="polite"
            aria-label={t.companionHeading}
            data-testid="companion-messages"
            className="max-h-[46vh] min-h-[200px] flex-1 space-y-3 overflow-y-auto pe-1 lg:max-h-[52vh]"
          >
            {visible.length === 0 && roomDef && (
              <div
                data-testid="chat-room-intro"
                className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <p className="text-[11px] font-medium text-sky-200">
                  {fa ? 'معرفی اتاق' : 'About this room'}
                </p>
                <p className="text-sm leading-relaxed text-slate-100">
                  {fa
                    ? `این گفت‌وگو در اتاق «${roomDef.nameFa}» است: ${roomDef.purposeFa} ${
                        consultant ? `${consultantName(consultant, lang)} همراه این اتاق است.` : ''
                      }`
                    : `This conversation is in “${roomDef.nameEn}”: ${roomDef.purposeEn} ${
                        consultant ? `${consultantName(consultant, lang)} is the companion here.` : ''
                      }`}
                </p>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {fa
                    ? 'این متن معرفی اتاق است و پاسخ مدل نیست.'
                    : 'This text introduces the room; it is not a model answer.'}
                </p>
                {starters.length > 0 && (
                  <ul className="flex flex-wrap gap-2 pt-1" data-testid="chat-room-starters">
                    {starters.map((starter) => (
                      <li key={starter}>
                        <button
                          type="button"
                          disabled={chatPending}
                          onClick={() => send(starter)}
                          className="min-h-[36px] rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {starter}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {visible.map((msg) => {
              const displayText =
                msg.id === 'msg-welcome' ? noorWelcome(lang) : msg.text;
              const sourceLabel = sourceLabelFor(msg);
              return (
                <div
                  key={msg.id}
                  data-testid="chat-message"
                  data-sender={msg.sender}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-sky-200 text-slate-950'
                        : msg.urgent
                          ? 'border border-rose-300/50 bg-rose-400/15 text-rose-50'
                          : msg.source === 'error'
                            ? 'border border-rose-300/40 bg-rose-400/10 text-rose-100'
                            : 'border border-white/10 bg-white/[0.045] text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{displayText}</p>
                    {sourceLabel && (
                      <p
                        data-testid="companion-source"
                        className={`mt-1.5 text-[11px] ${
                          msg.source === 'error'
                            ? 'text-rose-200'
                            : msg.source === 'model'
                              ? 'text-sky-200'
                              : 'text-slate-400'
                        }`}
                      >
                        {sourceLabel}
                      </p>
                    )}
                    {msg.source === 'error' && canRetry && (
                      <button
                        type="button"
                        onClick={onRetryChat}
                        data-testid="companion-retry"
                        className="mt-2 inline-flex min-h-[36px] items-center rounded-xl bg-rose-100 px-3 text-xs font-semibold text-slate-950 hover:bg-white"
                      >
                        {lang === 'fa' ? 'تلاش دوباره' : 'Try again'}
                      </button>
                    )}
                    {msg.suggestedSchedule && onAddScheduleItem && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                        <span className="text-xs text-sky-200">
                          {msg.suggestedSchedule.title} · {msg.suggestedSchedule.timeSlot}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onAddScheduleItem({
                              title: msg.suggestedSchedule!.title,
                              timeSlot: msg.suggestedSchedule!.timeSlot,
                              cadence: msg.suggestedSchedule!.cadence,
                              category: msg.suggestedSchedule!.category,
                              source: 'ai-agent',
                              status: 'accepted',
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-200 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                        >
                          <CalendarPlus aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{t.confirmReset}</span>
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="mt-1 font-mono text-[10px] text-slate-500">
                    {msg.sender === 'user' ? t.you : t.companion} ·{' '}
                    {msg.id === 'msg-welcome' ? (fa ? '۰۹:۰۰' : '09:00') : msg.timestamp}
                  </span>
                </div>
              );
            })}

            {chatPending && (
              <div
                data-testid="companion-pending"
                role="status"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-sky-200"
              >
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:240ms]" />
                <span className="ms-1">{t.listeningGently}</span>
              </div>
            )}
          </div>

          {/* One-tap feelings and the composer. */}
          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(t.quickFeels as CalmHubQuickFeel[]).map((feel, idx) => {
                const Icon = QUICK_FEEL_ICONS[idx] ?? Wind;
                const prompt = fa ? feel.promptFa : feel.promptEn;
                return (
                  <button
                    key={feel.id}
                    type="button"
                    disabled={chatPending}
                    onClick={() => send(prompt)}
                    className="liquid-pill inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-all hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    <span className="truncate">{feel.label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmitDraft} aria-busy={chatPending} className="space-y-2">
              <label htmlFor="companion-input" className="sr-only">
                {t.inputLabel}
              </label>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={handleMic}
                  disabled={chatPending || !voice.recognitionSupported}
                  aria-pressed={voice.listening || voice.requestingPermission}
                  aria-label={
                    voice.requestingPermission
                      ? fa
                        ? 'لغو درخواست مجوز میکروفون'
                        : 'Cancel the microphone permission request'
                      : voice.listening
                        ? fa
                          ? 'توقف میکروفون'
                          : 'Stop the microphone'
                        : fa
                          ? 'شنیدن با میکروفون'
                          : 'Listen with the microphone'
                  }
                  data-testid="voice-input"
                  className={`inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-xl px-3 transition-colors ${
                    voice.listening
                      ? 'border border-rose-300/50 bg-rose-300/20 text-rose-100'
                      : voice.requestingPermission
                        ? 'border border-sky-300/50 bg-sky-300/20 text-sky-100'
                        : 'liquid-pill text-sky-300 hover:bg-white/15'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  {voice.listening ? (
                    <MicOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Mic
                      aria-hidden="true"
                      className={`h-4 w-4 ${voice.requestingPermission ? 'animate-pulse' : ''}`}
                    />
                  )}
                </button>

                <textarea
                  id="companion-input"
                  data-testid="companion-input"
                  rows={2}
                  disabled={chatPending}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t.inputPlaceholder}
                  enterKeyHint="send"
                  className="min-h-[44px] min-w-0 flex-1 resize-none rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none disabled:opacity-50"
                />

                {chatPending && onCancelChat && (
                  <button
                    type="button"
                    onClick={onCancelChat}
                    data-testid="companion-stop"
                    aria-label={fa ? 'توقف پاسخ' : 'Stop the answer'}
                    className="inline-flex h-11 items-center rounded-xl border border-white/20 bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10 shrink-0"
                  >
                    {fa ? 'توقف' : 'Stop'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={chatPending || !draft.trim()}
                  aria-label={t.send}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{t.send}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                {fa
                  ? 'کلید اینتر می‌فرستد؛ شیفت+اینتر خط تازه می‌سازد. تا پاسخ نرسد، پیام تازه‌ای فرستاده نمی‌شود.'
                  : 'Enter sends; Shift+Enter starts a new line. One message is sent at a time.'}
              </p>
            </form>

            {voiceStatus && (
              <p
                role="status"
                data-testid="voice-status"
                className={`text-[11px] leading-relaxed ${
                  voice.problem ? 'text-amber-200' : 'text-sky-200'
                }`}
              >
                {voiceStatus}
              </p>
            )}
          </div>
        </section>
      </div>

      <p
        role="note"
        data-testid="chat-disclosure"
        className="rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-relaxed text-amber-100"
      >
        {fa
          ? 'این همراه یک سیستم هوش مصنوعی است، نه روان‌شناس یا روان‌پزشک دارای مجوز. تشخیص نمی‌دهد و دارو تجویز نمی‌کند. پاسخ‌ها از مدل زبانی روی سرویس امن کلینیک می‌آید و با برچسب منبع نشان داده می‌شوند؛ اگر سرویس در دسترس نباشد، خطا نشان داده می‌شود و پاسخی ساخته نمی‌شود.'
          : 'This companion is an AI system, not a licensed psychologist or psychiatrist. It does not diagnose or prescribe. Answers come from a language model on the clinic’s secure service and are labelled by source; if the service is unavailable an error is shown and no answer is invented.'}
      </p>

      {!roomDef && (
        <p className="text-center text-[11px] text-slate-400">
          <MessageCircleHeart aria-hidden="true" className="me-1 inline h-3.5 w-3.5 text-sky-300" />
          {fa
            ? 'برای گفت‌وگو در یک اتاق کلینیک، از صفحه اتاق‌ها وارد شوید.'
            : 'To talk inside a clinic room, open one from the rooms screen.'}
        </p>
      )}

      {qaRequested && qaOpen && (
        <VoiceQaPanel
          voice={voice}
          onClose={() => {
            setQaOpen(false);
            stopSpeaking();
          }}
        />
      )}
    </section>
  );
}
