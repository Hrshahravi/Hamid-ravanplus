import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  History,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  accountProblem,
  deleteConversation,
  ensureAnonymousSession,
  listConversations,
  type StoredConversation,
} from '../api/accountClient';
import { ROOMS } from '../three/rooms/roomsData';
import { ConsultantAvatar, type ConsultState } from '../three/consult/ConsultantAvatar';
import type { ChatMessage, LocaleCode } from '../types/mindsync';
import { useSpeechVoice } from '../voice/useSpeechVoice';
import { expressionForTurn } from '../voice/avatarExpression';
import { PrivateCasePanel } from './PrivateCasePanel';
import { VoicePicker } from './VoicePicker';
import { GoogleAccountPill } from './GoogleAccountPill';

/*
 * The consultation page: a large 3D assistant, a compact transcript, one clear
 * microphone button, an end-conversation button and a text fallback that is
 * always available. Anonymous by default: no name, phone or account is asked
 * for; the Worker's session cookie holds the conversation.
 *
 * It is a consultation with an AI assistant, not with a licensed human: the
 * label under the avatar says so, and a crisis to life keeps its own answer from
 * the Worker before any model is called.
 */

interface ConsultationPageProps {
  lang: LocaleCode;
  room: string | null;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  chatPending: boolean;
  canRetry: boolean;
  onRetry: () => void;
  onCancelChat?: () => void;
  onResetRoom: () => void;
  onSelectRoom: (room: string | null) => void;
  /** Opens a concrete stored conversation instead of just its newest room thread. */
  onOpenConversation?: (conversation: StoredConversation) => void;
  onBack: () => void;
  hasLiveChat: boolean;
}

export function ConsultationPage({
  lang,
  room,
  messages,
  onSendMessage,
  chatPending,
  canRetry,
  onRetry,
  onCancelChat,
  onResetRoom,
  onSelectRoom,
  onOpenConversation,
  onBack,
  hasLiveChat,
}: ConsultationPageProps) {
  const fa = lang === 'fa';
  const roomDef = room ? ROOMS.find((entry) => entry.id === room) ?? null : null;
  const [draft, setDraft] = useState('');
  const [voiceOut, setVoiceOut] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const voiceOutRef = useRef(voiceOut);
  voiceOutRef.current = voiceOut;
  const autoListenRef = useRef<() => void>(() => {});
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [panel, setPanel] = useState<'none' | 'history' | 'case'>('none');
  const [account, setAccount] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [conversationBusy, setConversationBusy] = useState<string | null>(null);
  const [historyNote, setHistoryNote] = useState<string | null>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const spokenId = useRef<string | null>(null);
  const pendingRef = useRef(chatPending);
  pendingRef.current = chatPending;

  const voice = useSpeechVoice(lang);
  const { speak, synthesisSupported, stopSpeaking, stopListening, startListening, clearProblem } =
    voice;

  const visible = useMemo(
    () => messages.filter((message) => (message.room ?? null) === room),
    [messages, room],
  );
  const lastAnswer = useMemo(() => {
    for (let index = visible.length - 1; index >= 0; index -= 1) {
      const message = visible[index];
      if (message.sender === 'companion' && message.source !== 'error') return message;
    }
    return null;
  }, [visible]);
  const lastAnswerId = lastAnswer?.id ?? null;
  const lastAnswerText = lastAnswer?.text ?? '';
  const lastWasError = visible.length > 0 && visible[visible.length - 1].source === 'error';

  const avatarState: ConsultState =
    voice.listening || voice.requestingPermission
      ? 'listening'
      : chatPending
      ? 'thinking'
      : voice.speaking
        ? 'speaking'
        : !hasLiveChat || lastWasError
          ? 'error'
          : 'idle';

  // The face follows the same turn as the chat page: one Noor everywhere.
  const avatarExpression = useMemo(
    () => expressionForTurn({ text: lastAnswerText, room, state: avatarState }),
    [lastAnswerText, room, avatarState],
  );

  const connection = !hasLiveChat
    ? fa
      ? 'آفلاین — موتور محلی پاسخ می‌دهد'
      : 'Offline — the local engine answers'
    : account === 'ready'
      ? fa
        ? 'متصل — گفت‌وگوی محرمانه روی سرور کلینیک'
        : 'Connected — private conversation on the clinic server'
      : account === 'checking'
        ? fa
          ? 'در حال بررسی اتصال…'
          : 'Checking the connection…'
        : fa
          ? 'متصل به مدل — ذخیره‌سازی حساب در دسترس نیست'
          : 'Model connected — account storage unavailable';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await ensureAnonymousSession();
      if (!cancelled) setAccount(result.ok ? 'ready' : 'unavailable');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!voiceOut || !lastAnswerId) return;
    if (spokenId.current === lastAnswerId) return;
    spokenId.current = lastAnswerId;
    if (voice.canSpeak && lastAnswerText) {
      speak(lastAnswerText, { onEnd: () => autoListenRef.current() });
    }
  }, [voiceOut, lastAnswerId, lastAnswerText, voice.canSpeak, speak]);

  useEffect(() => {
    if (!chatPending) return;
    stopSpeaking();
    stopListening();
  }, [chatPending, stopSpeaking, stopListening]);

  useEffect(() => {
    spokenId.current = lastAnswerId;
    stopSpeaking();
    stopListening();
    clearProblem();
    setConfirmEnd(false);
    setDraft('');
    setPanel('none');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  // Opening a stored conversation replaces the transcript in the same room;
  // its older last answer must not suddenly be read aloud.
  const transcriptHead = visible[0]?.id ?? '';
  const transcriptHeadRef = useRef(transcriptHead);
  useEffect(() => {
    if (transcriptHeadRef.current === transcriptHead) return;
    transcriptHeadRef.current = transcriptHead;
    spokenId.current = lastAnswerId;
    stopSpeaking();
    stopListening();
  }, [transcriptHead, lastAnswerId, stopSpeaking, stopListening]);

  useEffect(() => {
    const element = streamRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [visible.length, chatPending]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || chatPending || pendingRef.current) return;
    voice.primeVoice();
    stopSpeaking();
    stopListening();
    clearProblem();
    onSendMessage(text);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || chatPending) return;
    send(draft);
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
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

  autoListenRef.current = () => {
    if (!handsFreeRef.current || !voiceOutRef.current || pendingRef.current) return;
    if (!voice.recognitionSupported || voice.listening || voice.requestingPermission) return;
    beginListening();
  };

  const toggleHandsFree = () => {
    voice.primeVoice();
    const next = !handsFree;
    setHandsFree(next);
    if (next && !voiceOut && voice.canSpeak) {
      spokenId.current = null;
      setVoiceOut(true);
    }
  };

  const toggleVoiceOut = () => {
    voice.primeVoice();
    if (voiceOut) {
      stopSpeaking();
      setVoiceOut(false);
      return;
    }
    if (!voice.canSpeak) return;
    setVoiceOut(true);
    spokenId.current = null;
  };

  const endConversation = () => {
    setConfirmEnd(false);
    stopSpeaking();
    stopListening();
    clearProblem();
    setVoiceOut(false);
    spokenId.current = null;
    setDraft('');
    onResetRoom();
  };

  const openHistory = () => {
    setPanel(panel === 'history' ? 'none' : 'history');
    setHistoryNote(null);
    void (async () => {
      const listed = await listConversations();
      if (listed.ok) setConversations(listed.conversations ?? []);
    })();
  };

  /*
   * Deleting a conversation is the visitor's own choice. The current room is
   * cleared through the same reset the end button uses; another room's stored
   * conversation is deleted here and disappears from the list.
   */
  const removeConversation = (conversation: StoredConversation) => {
    if (conversationBusy) return;
    setHistoryNote(null);
    if ((conversation.room ?? null) === room) {
      setConversations((prev) => prev.filter((entry) => entry.id !== conversation.id));
      onResetRoom();
      return;
    }
    setConversationBusy(conversation.id);
    void (async () => {
      const deleted = await deleteConversation(conversation.id);
      setConversationBusy(null);
      if (!deleted.ok) {
        setHistoryNote(accountProblem(deleted.problem, fa));
        return;
      }
      setConversations((prev) => prev.filter((entry) => entry.id !== conversation.id));
    })();
  };

  const openCase = () => {
    setPanel(panel === 'case' ? 'none' : 'case');
  };

  return (
    <section data-testid="consultation-page" className="space-y-4">
      <header className="spatial-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={fa ? 'بازگشت' : 'Back'}
            className="liquid-pill inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-xl px-3 text-slate-100 hover:bg-white/15"
          >
            {fa ? (
              <ArrowRight aria-hidden="true" className="h-4 w-4 text-sky-300" />
            ) : (
              <ArrowLeft aria-hidden="true" className="h-4 w-4 text-sky-300" />
            )}
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold text-slate-50 sm:text-xl">
              {fa ? 'مشاورهٔ محرمانه' : 'Private consultation'}
            </h1>
            <p data-testid="consult-connection" className="text-[11px] text-slate-400">
              {connection}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={openHistory}
            aria-pressed={panel === 'history'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium ${
              panel === 'history' ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-200 hover:bg-white/15'
            }`}
          >
            <History aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{fa ? 'گفت‌وگوهای من' : 'My conversations'}</span>
          </button>
          <button
            type="button"
            onClick={openCase}
            aria-pressed={panel === 'case'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium ${
              panel === 'case' ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-200 hover:bg-white/15'
            }`}
          >
            <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{fa ? 'پروندهٔ خصوصی من' : 'My private case file'}</span>
          </button>
          <GoogleAccountPill lang={lang} />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <ConsultantAvatar
            lang={lang}
            state={avatarState}
            viseme={voice.viseme}
            expression={avatarExpression}
          />

          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <span className="text-[11px] text-slate-400">{fa ? 'اتاق گفت‌وگو:' : 'Room:'}</span>
            <button
              type="button"
              onClick={() => onSelectRoom(null)}
              aria-pressed={room === null}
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
                onClick={() => onSelectRoom(entry.id)}
                aria-pressed={room === entry.id}
                className={`min-h-[36px] rounded-xl px-2.5 text-[11px] ${
                  room === entry.id ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-300'
                }`}
              >
                {fa ? entry.nameFa : entry.nameEn}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-[340px] flex-col gap-3 lg:col-span-5">
          <section
            aria-label={roomDef ? (fa ? roomDef.nameFa : roomDef.nameEn) : fa ? 'گفت‌وگو' : 'Conversation'}
            className="spatial-glass flex flex-1 flex-col gap-3 rounded-3xl p-4"
          >
            <p className="text-xs font-medium text-sky-200">
              {roomDef
                ? fa
                  ? `${roomDef.nameFa} — ${roomDef.purposeFa}`
                  : roomDef.nameEn
                : fa
                  ? 'همراه عمومی کلینیک'
                  : 'The clinic’s general companion'}
            </p>
            <div
              ref={streamRef}
              role="log"
              aria-live="polite"
              data-testid="consult-transcript"
              className="max-h-[36vh] min-h-[160px] flex-1 space-y-2.5 overflow-y-auto pe-1 lg:max-h-[44vh]"
            >
              {visible.map((message) => (
                <div
                  key={message.id}
                  data-testid="consult-message"
                  data-sender={message.sender}
                  className={`max-w-[94%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    message.sender === 'user'
                      ? 'ms-auto bg-sky-200 text-slate-950'
                      : message.source === 'error'
                        ? 'border border-rose-300/40 bg-rose-400/10 text-rose-100'
                        : 'border border-white/10 bg-white/[0.045] text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  {message.sender === 'companion' && message.source && message.source !== 'error' && (
                    <p data-testid="consult-source" className="mt-1 text-[11px] text-sky-200">
                      {message.source === 'model'
                        ? fa
                          ? 'پاسخ از مدل'
                          : 'Model answer'
                        : fa
                          ? 'پاسخ ایمنی کلینیک — ارجاع به انسان'
                          : 'Clinic safety answer — a human referral'}
                    </p>
                  )}
                  {message.source === 'error' && canRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      data-testid="consult-retry"
                      className="mt-2 rounded-xl bg-rose-100 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-white"
                    >
                      {fa ? 'تلاش دوباره' : 'Try again'}
                    </button>
                  )}
                </div>
              ))}
              {chatPending && (
                <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-sky-200">
                  {fa ? 'در حال اندیشیدن…' : 'Thinking…'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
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
                        ? 'گفت‌وگوی صوتی با میکروفون'
                        : 'Speak with the microphone'
                }
                data-testid="consult-mic"
                className={`inline-flex h-12 min-w-[44px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold ${
                  voice.listening
                    ? 'border border-rose-300/50 bg-rose-300/20 text-rose-100'
                    : voice.requestingPermission
                      ? 'border border-sky-300/50 bg-sky-300/20 text-sky-100'
                      : 'bg-sky-200 text-slate-950 hover:bg-sky-100'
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
                <span>
                  {voice.requestingPermission
                    ? fa
                      ? 'مجوز میکروفون…'
                      : 'Allow mic…'
                    : voice.listening
                      ? fa
                        ? 'توقف شنیدن'
                        : 'Stop listening'
                      : fa
                        ? 'حرف بزنید'
                        : 'Speak'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleVoiceOut}
                disabled={!voice.canSpeak}
                aria-pressed={voiceOut}
                aria-label={fa ? 'خواندن پاسخ با صدا' : 'Read answers aloud'}
                className={`inline-flex h-12 min-w-[44px] items-center justify-center rounded-2xl px-3 ${
                  voiceOut ? 'bg-emerald-300/20 text-emerald-100' : 'liquid-pill text-slate-200'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {voiceOut ? (
                  <Volume2 aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <VolumeX aria-hidden="true" className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleHandsFree}
                disabled={!voice.recognitionSupported || !voice.canSpeak}
                aria-pressed={handsFree}
                aria-label={
                  handsFree
                    ? fa
                      ? 'شنیدن خودکار پس از پاسخ روشن است'
                      : 'Auto-listen after answers is on'
                    : fa
                      ? 'شنیدن خودکار پس از پاسخ'
                      : 'Listen automatically after answers'
                }
                data-testid="consult-hands-free"
                className={`inline-flex h-12 min-w-[44px] items-center justify-center rounded-2xl px-3 ${
                  handsFree ? 'bg-sky-300/20 text-sky-100' : 'liquid-pill text-slate-200'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Mic aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                disabled={chatPending}
                data-testid="consult-end"
                className="liquid-pill inline-flex h-12 min-w-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15 disabled:opacity-40"
              >
                <PhoneOff aria-hidden="true" className="h-4 w-4 text-rose-300" />
                <span className="hidden sm:inline">{fa ? 'پایان گفت‌وگو' : 'End'}</span>
              </button>
            </div>

            <VoicePicker lang={lang} voice={voice} />

            {confirmEnd && (
              <div
                role="dialog"
                aria-label={fa ? 'پایان این گفت‌وگو' : 'End this conversation'}
                data-testid="consult-end-confirm"
                className="space-y-2 rounded-2xl border border-rose-300/35 bg-rose-400/10 p-3"
              >
                <p className="text-xs text-rose-50">
                  {fa
                    ? 'این گفت‌وگو پایان یابد؟ فقط گفت‌وگوی همین اتاق پاک می‌شود.'
                    : 'End this conversation? Only this room’s conversation is cleared.'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={endConversation}
                    className="min-h-[40px] rounded-xl bg-rose-200 px-3 text-xs font-semibold text-slate-950 hover:bg-white"
                  >
                    {fa ? 'پایان گفت‌وگو' : 'End conversation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(false)}
                    className="liquid-pill min-h-[40px] rounded-xl px-3 text-xs text-slate-100 hover:bg-white/15"
                  >
                    {fa ? 'ادامه' : 'Continue'}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} aria-busy={chatPending} className="space-y-2">
              <label htmlFor="consult-input" className="sr-only">
                {fa ? 'پیام نوشتاری' : 'Written message'}
              </label>
              <div className="flex items-end gap-2">
                <textarea
                  id="consult-input"
                  data-testid="consult-input"
                  rows={2}
                  disabled={chatPending}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    fa
                      ? 'اگر صدا در دسترس نیست، همین‌جا بنویسید…'
                      : 'If voice is unavailable, write here…'
                  }
                  className="min-h-[44px] min-w-0 flex-1 resize-none rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none disabled:opacity-50"
                />
                {chatPending && onCancelChat && (
                  <button
                    type="button"
                    onClick={onCancelChat}
                    data-testid="consult-stop"
                    aria-label={fa ? 'توقف پاسخ' : 'Stop the answer'}
                    className="inline-flex h-11 shrink-0 items-center rounded-xl border border-white/20 bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10"
                  >
                    {fa ? 'توقف' : 'Stop'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={chatPending || !draft.trim()}
                  aria-label={fa ? 'فرستادن' : 'Send'}
                  data-testid="consult-send"
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {chatPending ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  <span>{fa ? 'فرستادن' : 'Send'}</span>
                </button>
              </div>
            </form>

            {(voice.problem ||
              voice.requestingPermission ||
              voice.interim ||
              voice.ttsProblem ||
              voice.missingVoice) && (
              <p role="status" data-testid="consult-voice-status" className="text-[11px] text-amber-200">
                {voice.problem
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
                        : fa
                          ? 'این دستگاه صدای فارسیِ مرورگر را ندارد؛ پاسخ‌ها نوشته می‌شوند.'
                          : 'This device has no Persian browser voice; answers stay written.'}
              </p>
            )}
          </section>
        </div>
      </div>

      {panel === 'history' && (
        <section className="spatial-glass space-y-2 rounded-3xl p-4" data-testid="consult-history">
          <h2 className="text-sm font-semibold text-slate-50">
            {fa ? 'گفت‌وگوهای من' : 'My conversations'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {fa
              ? 'فقط گفت‌وگوهای همین حساب؛ با ورود اختیاری گوگل، تاریخچه در دستگاه‌های دیگر هم همین‌جاست.'
              : 'Only this account’s conversations; with optional Google sign-in the same history is here on your other devices.'}
          </p>
          {historyNote && (
            <p role="status" data-testid="consult-history-note" className="text-xs text-amber-200">
              {historyNote}
            </p>
          )}
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-300">
              {fa ? 'هنوز گفت‌وگوی ذخیره‌شده‌ای نیست.' : 'No stored conversation yet.'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {conversations.map((conversation) => (
                <li key={conversation.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenConversation
                        ? onOpenConversation(conversation)
                        : onSelectRoom(conversation.room ?? null)
                    }
                    className="liquid-pill min-h-[40px] min-w-0 flex-1 rounded-xl px-3 text-start text-xs text-slate-100 hover:bg-white/15"
                  >
                    {conversation.room
                      ? ((fa
                          ? ROOMS.find((entry) => entry.id === conversation.room)?.nameFa
                          : ROOMS.find((entry) => entry.id === conversation.room)?.nameEn) ??
                        conversation.room)
                      : fa
                        ? 'همراه عمومی'
                        : 'General companion'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeConversation(conversation)}
                    disabled={conversationBusy === conversation.id}
                    aria-label={
                      fa
                        ? 'حذف این گفت‌وگو'
                        : 'Delete this conversation'
                    }
                    data-testid="consult-history-delete"
                    className="liquid-pill inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-200 hover:bg-white/15 disabled:opacity-40"
                  >
                    {conversationBusy === conversation.id ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {panel === 'case' && (
        <div data-testid="consult-case">
          <PrivateCasePanel lang={lang} />
        </div>
      )}
    </section>
  );
}
