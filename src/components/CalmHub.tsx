import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Disc3,
  Feather,
  LifeBuoy,
  MessageCircleHeart,
  Moon,
  Orbit,
  Pause,
  Play,
  Plus,
  Send,
  Sun,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { MOOD_PRESETS, SOUNDSCAPE_TRACKS } from '../data/platformsData';
import { ROOMS } from '../three/rooms/roomsData';
import { CheckInApi } from '../hooks/useCheckIn';
import { EXTRA_STRINGS } from '../i18n/extra';
import {
  localizeMood,
  localizeScheduleItem,
  SOUNDSCAPE_FA,
  UI_STRINGS,
} from '../i18n/translations';
import {
  ChatMessage,
  LocaleCode,
  MoodId,
  ScheduleItem,
  SoundscapeId,
  SpatialDirection,
} from '../types/mindsync';
import {
  computeSpatialCoordinates,
  getBreathingPhase,
  getMoodRecommendation,
} from '../utils/companionEngine';
import { spatialAudioEngine } from '../utils/spatialAudioEngine';
import { breathScale } from '../utils/breathingCycle';
import { AudioVisualizer } from './AudioVisualizer';
import { BreathingOrb } from './BreathingOrb';
import { DailyCheckIn } from './DailyCheckIn';

interface CalmHubProps {
  lang: LocaleCode;
  checkIn: CheckInApi;
  onOpenUrgent: () => void;
  muted: boolean;
  onToggleMute: () => void;
  selectedMood: MoodId;
  onSelectMood: (mood: MoodId) => void;
  activeSoundscapeId: SoundscapeId;
  onSelectSoundscape: (id: SoundscapeId) => void;
  spatialDirection: SpatialDirection;
  onSelectDirection: (dir: SpatialDirection) => void;
  azimuthDeg: number;
  onChangeAzimuth: (deg: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  volume: number;
  onChangeVolume: (vol: number) => void;
  autoOrbit: boolean;
  onToggleAutoOrbit: () => void;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  /** The clinic room this conversation is in, or null for the general companion. */
  room: string | null;
  onSelectRoom: (room: string | null) => void;
  /** True while a model answer is in flight: the input and the send are closed. */
  chatPending: boolean;
  /** True when the last turn failed and can be retried. */
  canRetry: boolean;
  onRetryChat: () => void;
  scheduleItems: ScheduleItem[];
  onAcceptSchedule: (id: string) => void;
  onSnoozeSchedule: (id: string) => void;
  onRescheduleItem: (id: string, nextTimeSlot: string) => void;
  onToggleCompleteItem: (id: string) => void;
  onRemoveScheduleItem: (id: string) => void;
  onAddScheduleItem: (item: {
    title: string;
    timeSlot: string;
    cadence: string;
    category: ScheduleItem['category'];
    source: ScheduleItem['source'];
    status?: ScheduleItem['status'];
  }) => void;
  breathingActive: boolean;
  breathingElapsed: number;
  onToggleBreathing: () => void;
}

const MOOD_ICONS: Record<MoodId, typeof Sun> = {
  radiant: Sun,
  calm: Waves,
  anxious: Wind,
  sad: CloudRain,
  overwhelmed: Anchor,
};

const SOUNDSCAPE_ICONS: Record<SoundscapeId, typeof CloudRain> = {
  'forest-rain': CloudRain,
  'deep-ocean': Waves,
  'night-breeze': Trees,
  'solfeggio-focus': Disc3,
};

const DIRECTION_CONTROLS: {
  id: SpatialDirection;
  angle: number;
  Icon: typeof ArrowUp;
}[] = [
  { id: 'front', angle: 0, Icon: ArrowUp },
  { id: 'right', angle: 90, Icon: ArrowRight },
  { id: 'back', angle: 180, Icon: ArrowDown },
  { id: 'left', angle: 270, Icon: ArrowLeft },
  { id: 'above', angle: 0, Icon: ChevronUp },
  { id: 'below', angle: 180, Icon: ChevronDown },
];

const QUICK_FEEL_ICONS = [Wind, Brain, Moon, Feather];
const QUICK_SCHEDULE_ICONS = [Wind, Moon, Sun];

export function CalmHub({
  lang,
  checkIn,
  onOpenUrgent,
  muted,
  onToggleMute,
  selectedMood,
  onSelectMood,
  activeSoundscapeId,
  onSelectSoundscape,
  spatialDirection,
  onSelectDirection,
  azimuthDeg,
  onChangeAzimuth,
  isPlaying,
  onTogglePlay,
  volume,
  onChangeVolume,
  autoOrbit,
  onToggleAutoOrbit,
  messages,
  onSendMessage,
  room,
  onSelectRoom,
  chatPending,
  canRetry,
  onRetryChat,
  scheduleItems,
  onAcceptSchedule,
  onSnoozeSchedule,
  onRescheduleItem,
  onToggleCompleteItem,
  onRemoveScheduleItem,
  onAddScheduleItem,
  breathingActive,
  breathingElapsed,
  onToggleBreathing,
}: CalmHubProps) {
  const dict = UI_STRINGS[lang];
  const t = dict.calmHub;
  const x = EXTRA_STRINGS[lang].hub;

  const [audioError, setAudioError] = useState('');
  const [draft, setDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [showCustomReminder, setShowCustomReminder] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customTime, setCustomTime] = useState(t.defaultCustomTime);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const messagesStreamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustomTime(t.defaultCustomTime);
  }, [lang, t.defaultCustomTime]);

  const rawMoodPreset = getMoodRecommendation(selectedMood);
  const moodPreset = localizeMood(selectedMood, lang, rawMoodPreset);

  const activeTrack =
    SOUNDSCAPE_TRACKS.find((track) => track.id === activeSoundscapeId) ?? SOUNDSCAPE_TRACKS[0];
  const activeTrackTitle =
    lang === 'fa' ? SOUNDSCAPE_FA[activeTrack.id].title : activeTrack.title;
  const activeTrackFreq =
    lang === 'fa' ? SOUNDSCAPE_FA[activeTrack.id].frequencyLabel : activeTrack.frequencyLabel;

  const spatialCoords = computeSpatialCoordinates(spatialDirection, azimuthDeg);
  const breathingState = getBreathingPhase(breathingElapsed, lang);

  useEffect(() => {
    const el = messagesStreamRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, isTyping]);

  useEffect(() => {
    if (!isPlaying) return;
    spatialAudioEngine.setBreath(breathingActive ? breathScale(breathingElapsed) : 1);
  }, [isPlaying, breathingActive, breathingElapsed]);

  useEffect(() => {
    if (isPlaying) {
      let started = false;
      try {
        started = spatialAudioEngine.start({
          baseFrequencyHz: activeTrack.baseFrequencyHz,
          harmonicHz: activeTrack.harmonicHz,
          noiseType: activeTrack.noiseType,
          volume,
          direction: spatialDirection,
          azimuthDeg,
        });
      } catch {
        started = false;
      }
      if (started) {
        setAudioError('');
        // Apply mute / volume immediately, overriding the fade-in ramp.
        spatialAudioEngine.updateSpatial(spatialDirection, azimuthDeg, volume, muted);
      } else {
        setAudioError(spatialAudioEngine.supported ? x.audioStartFailed : x.audioUnsupported);
        onTogglePlay();
      }
    } else {
      spatialAudioEngine.stop();
    }
    return () => {
      spatialAudioEngine.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeTrack.id]);

  useEffect(() => {
    if (isPlaying) {
      spatialAudioEngine.updateSpatial(spatialDirection, azimuthDeg, volume, muted);
    }
  }, [isPlaying, spatialDirection, azimuthDeg, volume, muted]);

  const sendWithPulse = (text: string) => {
    if (chatPending) return;
    setIsTyping(true);
    onSendMessage(text);
    window.setTimeout(() => setIsTyping(false), 380);
  };

  const handleSubmitDraft = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendWithPulse(draft.trim());
    setDraft('');
  };

  const handleAddCustomReminder = (e: FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customTime.trim()) return;
    onAddScheduleItem({
      title: customTitle.trim(),
      timeSlot: customTime.trim(),
      cadence: lang === 'fa' ? 'سفارشی' : 'Custom',
      category: 'Check-In',
      source: 'user',
      status: 'accepted',
    });
    setCustomTitle('');
    setShowCustomReminder(false);
  };

  const rad = ((azimuthDeg - 90) * Math.PI) / 180;
  const orbitRadius = spatialDirection === 'above' ? 30 : spatialDirection === 'below' ? 54 : 42;
  const markerX = 72 + Math.cos(rad) * orbitRadius;
  const markerY = 72 + Math.sin(rad) * orbitRadius;

  return (
    <div className="space-y-6">
      {/* TOP CENTERPIECE: Empathetic AI Companion + Smart AI Agent Schedule */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Empathetic AI Companion Front & Center */}
        <section
          aria-label={t.companionHeading}
          className="spatial-glass flex flex-col justify-between gap-4 rounded-3xl p-6 lg:col-span-7"
          data-testid="ai-companion-centerpiece"
        >
          {/* Header + Mood Selector */}
          <div className="space-y-3 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="liquid-pill flex h-9 w-9 items-center justify-center rounded-xl text-sky-300">
                  <MessageCircleHeart aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="font-display text-lg font-semibold text-slate-50 sm:text-xl">
                    {t.companionHeading}
                  </h1>
                  <p className="text-xs text-slate-400">
                    {t.arrivingLabel}: {moodPreset.label} · {moodPreset.cue}
                  </p>
                </div>
              </div>
            </div>

            <div role="group" aria-label={t.arrivingLabel} className="flex flex-wrap gap-2">
              {MOOD_PRESETS.map((preset) => {
                const active = preset.id === selectedMood;
                const Icon = MOOD_ICONS[preset.id];
                const localized = localizeMood(preset.id, lang, preset);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectMood(preset.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-sky-200 text-slate-950 shadow-md shadow-sky-400/20'
                        : 'liquid-pill text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{localized.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Conversation Stream */}
          <div
            ref={messagesStreamRef}
            role="log"
            aria-live="polite"
            aria-label={t.companionHeading}
            className="max-h-[260px] min-h-[190px] space-y-3 overflow-y-auto pe-1"
            data-testid="companion-messages"
          >
            {messages.map((msg) => {
              const displayText =
                msg.id === 'msg-welcome' && lang === 'fa'
                  ? 'به این فضای آرام خوش آمدید. هر کدام از حس‌های پایین را لمس کنید یا فکرتان را بنویسید—نیازی به توضیح کامل نیست.'
                  : msg.text;
              /*
               * Where an answer came from is always visible: the real model, the
               * local engine, or a failed request. A visitor must never read a
               * local or failed reply as an AI answer.
               */
              const sourceLabel =
                msg.sender !== 'companion' || !msg.source
                  ? null
                  : msg.source === 'model'
                    ? lang === 'fa' ? 'پاسخ از مدل Gemma 4' : 'Gemma 4 model answer'
                    : msg.source === 'error'
                      ? lang === 'fa' ? 'خطا — پاسخ مدل دریافت نشد' : 'Error — no model answer'
                      : msg.source === 'safety'
                        ? lang === 'fa' ? 'پاسخ ایمنی کلینیک — ارجاع به انسان' : 'Clinic safety answer — a human referral'
                        : lang === 'fa' ? 'موتور محلی — هوش مصنوعی متصل نیست' : 'Local engine — AI not connected';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-sky-200 text-slate-950'
                        : msg.urgent
                          ? 'border border-rose-300/50 bg-rose-400/15 text-rose-50'
                          : msg.source === 'error'
                            ? 'border border-rose-300/40 bg-rose-400/10 text-rose-100'
                            : 'border border-white/10 bg-white/[0.045] text-slate-100'
                    }`}
                  >
                    <p>{displayText}</p>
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
                    {msg.urgent && (
                      <button
                        type="button"
                        onClick={onOpenUrgent}
                        data-testid="companion-urgent-help"
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-white"
                      >
                        <LifeBuoy aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{x.openUrgentHelp}</span>
                      </button>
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
                    {msg.suggestedSchedule && (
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
                    {msg.sender === 'user' ? t.you : t.companion} · {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {isTyping && (
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-sky-200">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-300 [animation-delay:240ms]" />
                <span className="ms-1">{t.listeningGently}</span>
              </div>
            )}
          </div>

          {/* 1-Tap Feeling Chips + Custom Text Input */}
          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {t.quickFeels.map((feel, idx) => {
                const Icon = QUICK_FEEL_ICONS[idx] ?? Wind;
                const prompt = lang === 'fa' ? feel.promptFa : feel.promptEn;
                return (
                  <button
                    key={feel.id}
                    type="button"
                    onClick={() => sendWithPulse(prompt)}
                    className="liquid-pill inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-all hover:bg-white/15 whitespace-nowrap"
                  >
                    <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    <span className="truncate">{feel.label}</span>
                  </button>
                );
              })}
            </div>

            {/*
              The room the answer comes from. The eight ids are the clinic's own
              rooms, from the same data the 3D clinic is built from, and the API
              validates them against it; the general companion is the default.
            */}
            <p className="text-[11px] text-slate-300" data-testid="companion-room-label">
              {room === null
                ? lang === 'fa'
                  ? 'اتاق فعال: همراه عمومی'
                  : 'Active room: general companion'
                : lang === 'fa'
                  ? `اتاق فعال: ${ROOMS.find((entry) => entry.id === room)?.nameFa ?? ''}`
                  : `Active room: ${ROOMS.find((entry) => entry.id === room)?.nameEn ?? ''}`}
            </p>
            <div
              id="hub-companion"
              role="group"
              aria-label={lang === 'fa' ? 'اتاق گفت‌وگو' : 'Conversation room'}
              data-testid="companion-room"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                aria-pressed={room === null}
                onClick={() => onSelectRoom(null)}
                className={`min-h-[36px] rounded-xl px-2.5 text-[11px] ${room === null ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-300'}`}
              >
                {lang === 'fa' ? 'همراه عمومی' : 'General'}
              </button>
              {ROOMS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={room === entry.id}
                  onClick={() => onSelectRoom(entry.id)}
                  className={`min-h-[36px] rounded-xl px-2.5 text-[11px] ${room === entry.id ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-300'}`}
                >
                  {lang === 'fa' ? entry.nameFa : entry.nameEn}
                </button>
              ))}
            </div>

            {chatPending && (
              <p data-testid="companion-pending" role="status" className="text-[11px] text-sky-200">
                {lang === 'fa' ? 'همراه در حال نوشتن است…' : 'The companion is writing…'}
              </p>
            )}

            <form onSubmit={handleSubmitDraft} aria-busy={chatPending} className="flex gap-2">
              <label htmlFor="hub-companion-input" className="sr-only">
                {t.inputLabel}
              </label>
              <input
                id="hub-companion-input"
                type="text"
                disabled={chatPending}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t.inputPlaceholder}
                /*
                 * min-w-0 as well as flex-1: a text input keeps its own
                 * intrinsic width unless it is allowed to shrink, which pushed
                 * the send button 13 px past a 320 px screen.
                 */
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
              />
              <button
                type="submit"
                aria-label={t.send}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0"
              >
                <Send aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{t.send}</span>
              </button>
            </form>
          </div>
        </section>

        {/* Smart AI Agent Schedule Panel */}
        <section
          aria-label={t.schedulerHeading}
          className="spatial-glass flex flex-col justify-between gap-4 rounded-3xl p-6 lg:col-span-5"
          data-testid="smart-scheduler-panel"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="liquid-pill flex h-9 w-9 items-center justify-center rounded-xl text-sky-300">
                  <CalendarClock aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-50">
                    {t.schedulerHeading}
                  </h2>
                  <p className="font-mono text-xs text-slate-400 tabular-nums">
                    {t.checkInsCount(scheduleItems.length)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCustomReminder((prev) => !prev)}
                className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/15 whitespace-nowrap"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                <span>{t.addReminder}</span>
              </button>
            </div>

            {showCustomReminder && (
              <form
                onSubmit={handleAddCustomReminder}
                className="space-y-2.5 rounded-2xl border border-white/15 bg-white/[0.04] p-3.5"
              >
                <input
                  type="text"
                  aria-label={t.reminderTitleLabel}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={t.reminderTitlePlaceholder}
                  className="h-9 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-300/60 focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label={t.reminderTimeLabel}
                    value={customTime}
                    onChange={(e) => setCustomTime(e.target.value)}
                    className="h-9 flex-1 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                  >
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{t.save}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Schedule Items List */}
            <div className="max-h-[296px] space-y-2.5 overflow-y-auto pe-1" data-testid="active-schedule-list">
              {scheduleItems.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                  {t.emptySchedule}
                </p>
              ) : (
                scheduleItems.map((rawItem) => {
                  const item = localizeScheduleItem(rawItem, lang);
                  const isProposed = item.status === 'proposed';
                  const isDone = item.status === 'completed';
                  return (
                    <div
                      key={item.id}
                      className={`space-y-2 rounded-2xl border px-3.5 py-3 transition-colors ${
                        isProposed
                          ? 'border-sky-300/35 bg-sky-300/[0.08]'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-[160px] flex-1">
                          <p
                            className={`text-xs font-semibold leading-snug sm:text-sm ${
                              isDone ? 'text-slate-400 line-through' : 'text-slate-100'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {item.timeSlot} ·{' '}
                            {isProposed ? t.aiProposed : dict.scheduleCategories[item.category]}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isProposed ? (
                            <button
                              type="button"
                              onClick={() => onAcceptSchedule(item.id)}
                              className="inline-flex items-center gap-1 rounded-xl bg-sky-200 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                            >
                              <Check aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>{t.confirm}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onToggleCompleteItem(item.id)}
                              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                                isDone
                                  ? 'border border-emerald-300/40 bg-emerald-300/15 text-emerald-100'
                                  : 'liquid-pill text-slate-200 hover:bg-white/15'
                              }`}
                            >
                              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>{isDone ? t.done : t.check}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setReschedulingId((prev) => (prev === item.id ? null : item.id))
                            }
                            className="liquid-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15"
                          >
                            <Clock aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                            <span>{t.reschedule}</span>
                          </button>

                          <button
                            type="button"
                            aria-label={`${t.removePrefix} ${item.title}`}
                            onClick={() => onRemoveScheduleItem(item.id)}
                            className="liquid-pill inline-flex items-center rounded-xl p-1.5 text-slate-300 hover:bg-white/15"
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {reschedulingId === item.id && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSnoozeSchedule(item.id);
                              setReschedulingId(null);
                            }}
                            className="liquid-pill inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-sky-200 hover:bg-white/15"
                          >
                            <Clock aria-hidden="true" className="h-3 w-3" />
                            <span>{t.plusOneHour}</span>
                          </button>
                          {t.rescheduleSlots.map((slot) => {
                            const slotLabel = lang === 'fa' ? slot.fa : slot.en;
                            return (
                              <button
                                key={slot.en}
                                type="button"
                                onClick={() => {
                                  onRescheduleItem(item.id, slotLabel);
                                  setReschedulingId(null);
                                }}
                                className="liquid-pill inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-200 hover:bg-white/15"
                              >
                                <CalendarClock aria-hidden="true" className="h-3 w-3 text-sky-300" />
                                <span>{slotLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 1-Tap Quick Schedule Presets */}
          <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
            {t.quickSchedules.map((qs, idx) => {
              const Icon = QUICK_SCHEDULE_ICONS[idx] ?? Sun;
              const title = lang === 'fa' ? qs.titleFa : qs.titleEn;
              const timeSlot = lang === 'fa' ? qs.timeSlotFa : qs.timeSlotEn;
              return (
                <button
                  key={qs.id}
                  type="button"
                  onClick={() =>
                    onAddScheduleItem({
                      title,
                      timeSlot,
                      cadence: lang === 'fa' ? 'روزانه' : 'Daily',
                      category: qs.category,
                      source: 'user',
                      status: 'accepted',
                    })
                  }
                  className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/15 whitespace-nowrap"
                >
                  <Icon aria-hidden="true" className="h-3 w-3 text-sky-300" />
                  <span>+ {title}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* DAILY CHECK-IN + REMINDER */}
      <DailyCheckIn
        lang={lang}
        selectedMood={selectedMood}
        onSelectMood={onSelectMood}
        checkIn={checkIn}
      />

      {/* SECOND ROW: 3D Spatial Soundscape + Living 4-2-6 Breathing Orb */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* 3D Spatial Soundscape Stage */}
        <section
          aria-label={t.soundscapeHeading}
          className="spatial-glass space-y-4 rounded-3xl p-6 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-50">
                {t.soundscapeHeading}
              </h2>
              <p className="text-xs text-slate-400">
                {activeTrackTitle} · {activeTrackFreq}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={autoOrbit}
                onClick={onToggleAutoOrbit}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-all whitespace-nowrap ${
                  autoOrbit
                    ? 'bg-sky-300/20 text-sky-100 border border-sky-300/50'
                    : 'liquid-pill text-slate-300 hover:bg-white/15'
                }`}
              >
                <Orbit aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                <span>{t.orbit360}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  spatialAudioEngine.unlock();
                  onTogglePlay();
                }}
                aria-label={
                  isPlaying
                    ? `${t.pauseAudio} ${activeTrackTitle}`
                    : `${t.playAudio} ${activeTrackTitle}`
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-200 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100 whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{t.pauseAudio}</span>
                  </>
                ) : (
                  <>
                    <Play aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{t.playAudio}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SOUNDSCAPE_TRACKS.map((track) => {
              const selected = track.id === activeSoundscapeId;
              const Icon = SOUNDSCAPE_ICONS[track.id];
              const imgBroken = failedImages[track.id];
              const trackTitle = lang === 'fa' ? SOUNDSCAPE_FA[track.id].title : track.title;
              return (
                <button
                  key={track.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectSoundscape(track.id)}
                  className={`group overflow-hidden rounded-2xl border text-start transition-all ${
                    selected
                      ? 'border-sky-300/75 ring-1 ring-sky-300/40'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                    {!imgBroken ? (
                      <img
                        src={track.imagePath}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [track.id]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-slate-800 to-slate-950" />
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#070b14]/90 via-[#070b14]/25 to-transparent"
                    />
                    <span className="absolute bottom-2 start-2.5 end-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-50">
                      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span className="truncate">{trackTitle}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 items-center gap-4 border-t border-white/10 pt-4 sm:grid-cols-12">
            <div dir="ltr" className="flex flex-col items-center gap-1.5 sm:col-span-4">
              <div className="relative flex h-32 w-32 items-center justify-center">
                <svg
                  viewBox="0 0 144 144"
                  className="h-32 w-32"
                  role="img"
                  aria-label={`3D spatial field at ${dict.directions[spatialDirection]}, ${spatialCoords.azimuthDeg} degrees`}
                >
                  <circle
                    cx="72"
                    cy="72"
                    r="56"
                    fill="rgba(255,255,255,0.02)"
                    stroke="rgba(255,255,255,0.12)"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx="72"
                    cy="72"
                    r="42"
                    fill="none"
                    stroke="rgba(125,211,252,0.24)"
                  />
                  <line
                    x1="72"
                    y1="72"
                    x2={markerX}
                    y2={markerY}
                    stroke="rgba(186,230,253,0.55)"
                    strokeWidth="1.5"
                  />
                  <circle cx="72" cy="72" r="5" fill="#e2e8f0" />
                  <circle cx={markerX} cy={markerY} r={isPlaying ? 8 : 6.5} fill="#7dd3fc" />
                </svg>
              </div>
              <p
                className="font-mono text-[11px] text-sky-200 tabular-nums"
                data-testid="spatial-readout"
              >
                {dict.directions[spatialDirection].toUpperCase()} · {spatialCoords.azimuthDeg}° · HRTF
              </p>
            </div>

            <div className="space-y-3 sm:col-span-8">
              <div className="grid grid-cols-3 gap-2">
                {DIRECTION_CONTROLS.map(({ id, angle, Icon }) => {
                  const active = spatialDirection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onSelectDirection(id);
                        onChangeAzimuth(angle);
                      }}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                        active
                          ? 'bg-sky-200 text-slate-950'
                          : 'liquid-pill text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>{dict.directions[id]}</span>
                    </button>
                  );
                })}
              </div>

              <AudioVisualizer playing={isPlaying} drifting={autoOrbit} />

              <label className="flex items-center gap-3 text-xs text-slate-300">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-pressed={muted}
                  aria-label={muted ? x.unmuteAudio : x.muteAudio}
                  data-testid="mute-button"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    muted
                      ? 'border border-amber-300/50 bg-amber-300/15 text-amber-100'
                      : 'liquid-pill text-sky-300 hover:bg-white/15'
                  }`}
                >
                  {muted || volume === 0 ? (
                    <VolumeX aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Volume2 aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label={t.masterVolumeLabel}
                  aria-valuetext={muted ? x.muteAudio : `${Math.round(volume * 100)}%`}
                  min={0}
                  max={100}
                  value={Math.round(volume * 100)}
                  onChange={(e) => {
                    onChangeVolume(Number(e.target.value) / 100);
                    if (muted) onToggleMute();
                  }}
                  className={`h-1.5 flex-1 cursor-pointer accent-sky-300 ${muted ? 'opacity-50' : ''}`}
                />
                <span className="w-9 text-end font-mono tabular-nums">
                  {muted ? '0%' : `${Math.round(volume * 100)}%`}
                </span>
              </label>
              <p role="status" className="min-h-[1rem] text-xs text-amber-300">
                {audioError}
              </p>
            </div>
          </div>
        </section>

        {/* Living 4-2-6 Breathing Orb Companion Card */}
        <section
          aria-label={t.breatheIdleTitle}
          className="spatial-glass flex flex-col items-center justify-center rounded-3xl p-6 lg:col-span-4"
        >
          <BreathingOrb
            lang={lang}
            accentHex={rawMoodPreset.accentHex}
            moodLabel={moodPreset.label}
            active={breathingActive}
            breathingState={breathingState}
            elapsedSeconds={breathingElapsed}
            cycles={Math.floor(breathingElapsed / 12)}
            onToggle={onToggleBreathing}
          />
        </section>
      </div>
    </div>
  );
}
