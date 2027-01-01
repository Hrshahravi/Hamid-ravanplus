import type { AvatarViseme } from './avatarVisemes';

/** The engine that actually produced the sound for a QA run. */
export type VoiceQaEngine = 'idle' | 'server' | 'browser';

export type VoiceQaEndReason = 'ended' | 'stopped' | 'error';

export interface VoiceQaSnapshot {
  engine: VoiceQaEngine;
  speaking: boolean;
  /** Latest real audio RMS (0..1) from Web Audio; 0 when the engine exposes no PCM. */
  rms: number;
  peakRms: number;
  viseme: AvatarViseme;
  mouthActive: boolean;
  /** performance.now() timestamps of the run; null until each event happens. */
  requestedAt: number | null;
  audioStartAt: number | null;
  audioEndAt: number | null;
  firstLipMoveAt: number | null;
  /** audioStartAt - requestedAt, in milliseconds. */
  startLatencyMs: number | null;
  /** firstLipMoveAt - audioStartAt, in milliseconds. */
  lipLatencyMs: number | null;
  /** audioEndAt - audioStartAt, in milliseconds. */
  audioDurationMs: number | null;
  /** audioEndAt - requestedAt, in milliseconds. */
  totalMs: number | null;
  endReason: VoiceQaEndReason | null;
  error: string | null;
}

export function initialVoiceQaSnapshot(): VoiceQaSnapshot {
  return {
    engine: 'idle',
    speaking: false,
    rms: 0,
    peakRms: 0,
    viseme: 'rest',
    mouthActive: false,
    requestedAt: null,
    audioStartAt: null,
    audioEndAt: null,
    firstLipMoveAt: null,
    startLatencyMs: null,
    lipLatencyMs: null,
    audioDurationMs: null,
    totalMs: null,
    endReason: null,
    error: null,
  };
}

export type VoiceQaSampleKind = 'short' | 'long' | 'numbers' | 'dates' | 'mixed';

export interface VoiceQaSample {
  id: string;
  label: string;
  kind: VoiceQaSampleKind;
  text: string;
}

/** Fixed Persian samples covering the pronunciation and timing cases. */
export const VOICE_QA_SAMPLES: readonly VoiceQaSample[] = [
  {
    id: 'short',
    label: 'جملهٔ کوتاه',
    kind: 'short',
    text: 'سلام، من نور هستم. حالت چطور است؟',
  },
  {
    id: 'long',
    label: 'جملهٔ بلند',
    kind: 'long',
    text: 'می‌شنوم که این روزها سخت است و طبیعی است که خسته باشی. بیا اول یک نفس آرام بکشیم و بعد با هم یک قدم کوچک انتخاب کنیم تا امروز کمی سبک‌تر شویم. اگر دوست داشتی، از حال امروزت بیشتر بگو تا همان را با هم ببینیم. هر قدم کوچک که با آرامش برمی‌داری، به تو نشان می‌دهد که می‌توانی از این روزهای سخت هم عبور کنی و تنها نیستی.',
  },
  {
    id: 'numbers',
    label: 'اعداد',
    kind: 'numbers',
    text: 'عدد ۱۴۰۳ و ۲۵ دقیقه و ۱۲ جلسه و ۳٫۵ ساعت را با هم مرور می‌کنیم.',
  },
  {
    id: 'dates',
    label: 'تاریخ‌ها',
    kind: 'dates',
    text: 'جلسهٔ ما امروز ۱۴۰۵/۱۰/۱۱ ساعت ۱۶:۳۰ و جلسهٔ بعدی ۱۵ دی ۱۴۰۵ است.',
  },
  {
    id: 'mixed',
    label: 'انگلیسی داخل فارسی',
    kind: 'mixed',
    text: 'برای تمرین breathing و تمرین mindfulness، هر روز پنج دقیقه وقت بگذار و جملهٔ I am calm را آرام تکرار کن.',
  },
];

export function sampleKindLabel(kind: VoiceQaSampleKind): string {
  switch (kind) {
    case 'short':
      return 'کوتاه';
    case 'long':
      return 'بلند';
    case 'numbers':
      return 'اعداد';
    case 'dates':
      return 'تاریخ';
    case 'mixed':
      return 'فارسی/انگلیسی';
  }
}

export function visemeLabel(viseme: AvatarViseme): string {
  switch (viseme) {
    case 'aa':
      return 'باز (aa)';
    case 'E':
      return 'لبخندی (E)';
    case 'I':
      return 'باریک (I)';
    case 'O':
      return 'گرد (O)';
    case 'U':
      return 'غوزه (U)';
    default:
      return 'بسته (rest)';
  }
}

export function offsetMs(from: number | null, to: number | null): string {
  if (from === null || to === null) return '—';
  return `+${Math.max(0, Math.round(to - from))} ms`;
}

export function latencyMs(value: number | null): string {
  return value === null ? '—' : `${value} ms`;
}

