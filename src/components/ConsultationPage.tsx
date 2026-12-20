import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  History,
  Link2,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ensureAnonymousSession,
  generateCaseSummary,
  googleAccountUrl,
  listConversations,
  loadCaseRecord,
  type StoredConversation,
} from '../api/accountClient';
import { ROOMS } from '../three/rooms/roomsData';
import { ConsultantAvatar, type ConsultState } from '../three/consult/ConsultantAvatar';
import type { ChatMessage, LocaleCode } from '../types/mindsync';
import { useSpeechVoice } from '../voice/useSpeechVoice';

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
  onResetRoom: () => void;
  onSelectRoom: (room: string | null) => void;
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
  onResetRoom,
  onSelectRoom,
  onBack,
  hasLiveChat,
}: ConsultationPageProps) {
  const fa = lang === 'fa';
  const roomDef = room ? ROOMS.find((entry) => entry.id === room) ?? null : null;
  const [draft, setDraft] = useState('');
  const [voiceOut, setVoiceOut] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [panel, setPanel] = useState<'none' | 'history' | 'case'>('none');
  const [account, setAccount] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseNote, setCaseNote] = useState<string | null>(null);
  const [record, setRecord] = useState<{
    version: number;
    publishedAt?: string;
    userReported: { messageId: string; text: string; conversationId: string }[];
    aiInterpretation: { text: string };
  } | null>(null);
  const [versions, setVersions] = useState<number[]>([]);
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

  const avatarState: ConsultState = voice.listening
    ? 'listening'
    : chatPending
      ? 'thinking'
      : voice.speaking
        ? 'speaking'
        : !hasLiveChat || lastWasError
          ? 'error'
          : 'idle';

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
    if (synthesisSupported && lastAnswerText) speak(lastAnswerText);
  }, [voiceOut, lastAnswerId, lastAnswerText, synthesisSupported, speak]);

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

  useEffect(() => {
    const element = streamRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [visible.length, chatPending]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || chatPending || pendingRef.current) return;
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

  const handleMic = () => {
    if (chatPending) return;
    if (voice.listening) {
      stopListening();
      return;
    }
    clearProblem();
    startListening((heard) => {
      const text = heard.trim();
      if (!text || pendingRef.current) return;
      setDraft('');
      send(text);
    });
  };

  const toggleVoiceOut = () => {
    if (voiceOut) {
      stopSpeaking();
      setVoiceOut(false);
      return;
    }
    if (voice.missingVoice) return;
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
    void (async () => {
      const listed = await listConversations();
      if (listed.ok) setConversations(listed.conversations ?? []);
    })();
  };

  const openCase = () => {
    setPanel(panel === 'case' ? 'none' : 'case');
    setCaseNote(null);
    void (async () => {
      const loaded = await loadCaseRecord();
      if (!loaded.ok) {
        setCaseNote(loaded.problem);
        return;
      }
      setRecord(loaded.record as typeof record);
      setVersions((loaded.versions ?? []).map((entry) => entry.version));
    })();
  };

  const makeSummary = () => {
    if (caseBusy) return;
    setCaseBusy(true);
    setCaseNote(null);
    void (async () => {
      const generated = await generateCaseSummary();
      setCaseBusy(false);
      if (!generated.ok) {
        setCaseNote(generated.problem);
        return;
      }
      const loaded = await loadCaseRecord();
      if (loaded.ok) {
        setRecord(loaded.record as typeof record);
        setVersions((loaded.versions ?? []).map((entry) => entry.version));
      }
    })();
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
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <ConsultantAvatar lang={lang} state={avatarState} />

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
                          ? 'پاسخ از مدل Gemma 4'
                          : 'Gemma 4 model answer'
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
                aria-pressed={voice.listening}
                aria-label={
                  voice.listening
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
                    : 'bg-sky-200 text-slate-950 hover:bg-sky-100'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {voice.listening ? (
                  <MicOff aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Mic aria-hidden="true" className="h-4 w-4" />
                )}
                <span>
                  {voice.listening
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
                disabled={!synthesisSupported || voice.missingVoice}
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
                onClick={() => setConfirmEnd(true)}
                disabled={chatPending}
                data-testid="consult-end"
                className="liquid-pill inline-flex h-12 min-w-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15 disabled:opacity-40"
              >
                <PhoneOff aria-hidden="true" className="h-4 w-4 text-rose-300" />
                <span className="hidden sm:inline">{fa ? 'پایان گفت‌وگو' : 'End'}</span>
              </button>
            </div>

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

            {(voice.problem || voice.interim || voice.missingVoice) && (
              <p role="status" data-testid="consult-voice-status" className="text-[11px] text-amber-200">
                {voice.problem
                  ? voice.problem
                  : voice.interim
                    ? fa
                      ? `شنیده شد: ${voice.interim}`
                      : `Heard: ${voice.interim}`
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
            {fa ? 'گفت‌وگوهای این مرورگر' : 'Conversations in this browser'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {fa
              ? 'فقط گفت‌وگوهای همین حساب بی‌نام؛ حساب دیگری دیده نمی‌شود.'
              : 'Only this anonymous account’s conversations; no other account is shown.'}
          </p>
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-300">
              {fa ? 'هنوز گفت‌وگوی ذخیره‌شده‌ای نیست.' : 'No stored conversation yet.'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRoom(conversation.room ?? null)}
                    className="liquid-pill min-h-[40px] w-full rounded-xl px-3 text-start text-xs text-slate-100 hover:bg-white/15"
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
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {panel === 'case' && (
        <section className="spatial-glass space-y-3 rounded-3xl p-4" data-testid="consult-case">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-50">
              {fa ? 'پروندهٔ خصوصی من' : 'My private case file'}
            </h2>
            <button
              type="button"
              onClick={makeSummary}
              disabled={caseBusy}
              className="min-h-[40px] rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
            >
              {caseBusy
                ? fa
                  ? 'در حال نوشتن خلاصه…'
                  : 'Writing the summary…'
                : fa
                  ? 'ساختن خلاصهٔ تازه'
                  : 'Make a new summary'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {fa
              ? 'نوشته‌های خودتان عیناً نقل می‌شوند و تفسیر هوش مصنوعی جدا و برچسب‌دار است؛ این تشخیص نیست و بدون تأیید شما با کسی به اشتراک گذاشته نمی‌شود.'
              : 'Your own words are quoted exactly and the AI interpretation is separate and labelled; this is not a diagnosis and is shared with no one without your consent.'}
          </p>
          {caseNote && (
            <p role="status" className="text-xs text-amber-200">
              {caseNote}
            </p>
          )}
          {!record ? (
            <p className="text-xs text-slate-300">
              {fa ? 'هنوز خلاصه‌ای ساخته نشده است.' : 'No summary has been made yet.'}
            </p>
          ) : (
            <div className="space-y-2 text-xs text-slate-200">
              <p className="text-[11px] text-slate-400">
                {fa ? `نسخهٔ ${record.version}` : `Version ${record.version}`}
                {versions.length > 1
                  ? fa
                    ? ` · ${versions.length} نسخه نگه داشته شده`
                    : ` · ${versions.length} versions kept`
                  : ''}
              </p>
              <div className="space-y-1">
                <p className="font-semibold text-slate-100">
                  {fa ? 'نوشته‌های خودتان' : 'Your own words'}
                </p>
                {record.userReported.map((statement) => (
                  <p key={statement.messageId} className="rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                    {statement.text}
                  </p>
                ))}
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-slate-100">
                  {fa ? 'تفسیر هوش مصنوعی' : 'AI interpretation'}
                </p>
                <p className="rounded-xl border border-sky-300/25 bg-sky-300/[0.05] px-2.5 py-1.5">
                  {record.aiInterpretation.text}
                </p>
              </div>
            </div>
          )}
          {googleAccountUrl() && (
            <a
              href={googleAccountUrl()}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-xs text-sky-200 hover:underline"
            >
              <Link2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'اتصال اختیاری حساب گوگل' : 'Optional Google account link'}</span>
            </a>
          )}
        </section>
      )}
    </section>
  );
}
