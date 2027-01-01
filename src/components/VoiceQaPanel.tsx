import { useEffect, useRef, useState } from 'react';
import type { SpeechVoiceApi } from '../voice/useSpeechVoice';
import {
  VOICE_QA_SAMPLES,
  latencyMs,
  offsetMs,
  sampleKindLabel,
  visemeLabel,
  type VoiceQaEngine,
  type VoiceQaEndReason,
} from '../voice/voiceQa';

/*
 * Temporary, opt-in voice QA panel (?qa=voice). It is hidden from normal
 * visitors and never changes the default server voice path: samples can be
 * played through the server voice or, only for comparison, through the
 * browser voice. The readings are real: RMS comes from the Web Audio analyser
 * driving Noor's lip sync and the lip latency is measured from the first
 * non-rest viseme after the audio clock starts.
 */

interface VoiceQaRun {
  id: number;
  at: string;
  sample: string;
  engine: VoiceQaEngine;
  requestedAt: number;
  audioStartAt: number | null;
  audioEndAt: number | null;
  startLatencyMs: number | null;
  lipLatencyMs: number | null;
  audioDurationMs: number | null;
  peakRms: number;
  endReason: VoiceQaEndReason | null;
  error: string | null;
}

function endReasonLabel(reason: VoiceQaEndReason | null): string {
  if (reason === 'ended') return 'پایان طبیعی';
  if (reason === 'stopped') return 'متوقف شد';
  if (reason === 'error') return 'خطا';
  return '—';
}

export function VoiceQaPanel({
  voice,
  onClose,
}: {
  voice: SpeechVoiceApi;
  onClose: () => void;
}) {
  const qa = voice.qa;
  const [runs, setRuns] = useState<VoiceQaRun[]>([]);
  const [activeSample, setActiveSample] = useState<string | null>(null);
  const activeSampleRef = useRef<{ id: string; label: string } | null>(null);
  const recordedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!qa || qa.requestedAt === null || qa.audioEndAt === null) return;
    if (recordedRef.current === qa.requestedAt) return;
    recordedRef.current = qa.requestedAt;
    const sample = activeSampleRef.current;
    const run: VoiceQaRun = {
      id: qa.requestedAt,
      at: new Date().toLocaleTimeString('fa-IR'),
      sample: sample?.label ?? '—',
      engine: qa.engine,
      requestedAt: qa.requestedAt,
      audioStartAt: qa.audioStartAt,
      audioEndAt: qa.audioEndAt,
      startLatencyMs: qa.startLatencyMs,
      lipLatencyMs: qa.lipLatencyMs,
      audioDurationMs: qa.audioDurationMs,
      peakRms: qa.peakRms,
      endReason: qa.endReason,
      error: qa.error,
    };
    setRuns((previous) => [run, ...previous].slice(0, 8));
  }, [qa]);

  const play = (sampleId: string, label: string, text: string, engine: 'server' | 'browser') => {
    activeSampleRef.current = { id: sampleId, label };
    setActiveSample(sampleId);
    voice.speak(text, { engine });
  };

  const close = () => {
    voice.stopSpeaking();
    onClose();
  };

  const liveEngine = qa?.engine ?? 'idle';
  const browserEngine = liveEngine === 'browser';
  const rmsValue = qa?.rms ?? 0;
  const rmsPercent = Math.min(100, Math.max(0, Math.round(rmsValue * 400)));

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-950/75 p-2 pb-4 backdrop-blur-sm sm:items-center sm:p-4"
      data-testid="voice-qa-panel"
      dir="rtl"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="پنل QA صدای نور"
        className="my-auto w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/15 bg-[#0b1412]/95 p-4 text-slate-100 shadow-2xl"
        style={{ maxHeight: '92vh' }}
      >
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-sky-100">پنل QA صدای نور (موقت)</h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              فقط با <code className="rounded bg-white/10 px-1">?qa=voice</code> نمایش داده می‌شود و
              برای کاربران عادی مخفی است. مسیر پیش‌فرض همچنان صدای سرور است.
            </p>
          </div>
          <button
            type="button"
            data-testid="voice-qa-close"
            onClick={close}
            aria-label="بستن پنل QA"
            className="min-h-[40px] shrink-0 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-200 hover:bg-white/10"
          >
            بستن
          </button>
        </header>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span
            className={`rounded-full border px-2 py-1 ${
              liveEngine === 'server'
                ? 'border-emerald-300/40 bg-emerald-300/10 text-emerald-100'
                : liveEngine === 'browser'
                  ? 'border-amber-300/40 bg-amber-300/10 text-amber-100'
                  : 'border-white/15 bg-white/5'
            }`}
            data-testid="qa-engine"
          >
            موتور فعلی: {liveEngine === 'server' ? 'سرور (Edge)' : liveEngine === 'browser' ? 'مرورگر' : '—'}
          </span>
          <span
            className="rounded-full border border-white/15 bg-white/5 px-2 py-1"
            data-testid="qa-speaking"
          >
            وضعیت: {qa?.speaking ? 'در حال پخش' : 'آماده'}
          </span>
          <span className="text-slate-400">
            صدای سرور پیش‌فرض: {voice.usingServerVoice ? 'فعال' : 'غیرفعال'}
          </span>
          <span className="text-slate-400" data-testid="qa-browser-voice">
            صدای فارسی مرورگر:{' '}
            {voice.voiceName
              ? voice.voiceName
              : voice.missingVoice
                ? 'روی این دستگاه نصب نیست'
                : 'نامشخص'}
          </span>
          {(voice.ttsProblem || qa?.error) && (
            <span
              className="rounded-full border border-rose-300/40 bg-rose-300/10 px-2 py-1 text-rose-100"
              data-testid="qa-error"
            >
              خطا: {voice.ttsProblem || qa?.error}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-xs font-semibold text-sky-100">پایش زنده</h3>
            <dl className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">RMS واقعی صدا</dt>
                <dd className="font-mono text-sky-100" data-testid="qa-rms">
                  {browserEngine ? '— (PCM ندارد)' : rmsValue.toFixed(3)}
                </dd>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-sky-300 transition-[width] duration-100"
                  style={{ width: browserEngine ? '0%' : `${rmsPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">بیشترین RMS</dt>
                <dd className="font-mono" data-testid="qa-peak-rms">
                  {browserEngine ? '—' : (qa?.peakRms ?? 0).toFixed(3)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">حرکت لب</dt>
                <dd data-testid="qa-mouth-active">{qa?.mouthActive ? 'در حال حرکت' : 'بسته / ساکن'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">شکل لب</dt>
                <dd data-testid="qa-viseme">{visemeLabel(qa?.viseme ?? 'rest')}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="mb-2 text-xs font-semibold text-sky-100">زمان‌بندی</h3>
            <dl className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">شروع صدا (از درخواست)</dt>
                <dd className="font-mono" data-testid="qa-start-time">
                  {offsetMs(qa?.requestedAt ?? null, qa?.audioStartAt ?? null)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">پایان صدا (از درخواست)</dt>
                <dd className="font-mono" data-testid="qa-end-time">
                  {offsetMs(qa?.requestedAt ?? null, qa?.audioEndAt ?? null)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">تأخیر شروع پخش</dt>
                <dd className="font-mono" data-testid="qa-start-latency">
                  {latencyMs(qa?.startLatencyMs ?? null)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">تأخیر شروع حرکت لب</dt>
                <dd className="font-mono" data-testid="qa-lip-latency">
                  {latencyMs(qa?.lipLatencyMs ?? null)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">مدت پخش صدا</dt>
                <dd className="font-mono" data-testid="qa-audio-duration">
                  {latencyMs(qa?.audioDurationMs ?? null)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">پایان</dt>
                <dd data-testid="qa-end-reason">{endReasonLabel(qa?.endReason ?? null)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="qa-stop"
            onClick={() => voice.stopSpeaking()}
            className="min-h-[40px] rounded-xl border border-rose-300/40 bg-rose-300/10 px-3 text-xs font-medium text-rose-100 hover:bg-rose-300/20"
          >
            توقف پخش
          </button>
          {activeSample && (
            <span className="text-[11px] text-slate-400">
              نمونهٔ فعال:{' '}
              {VOICE_QA_SAMPLES.find((sample) => sample.id === activeSample)?.label ?? activeSample}
            </span>
          )}
        </div>

        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold text-sky-100">نمونه‌های استاندارد فارسی</h3>
          <ul className="space-y-2">
            {VOICE_QA_SAMPLES.map((sample) => (
              <li
                key={sample.id}
                data-testid={`qa-sample-${sample.id}`}
                className={`rounded-2xl border p-3 ${
                  activeSample === sample.id
                    ? 'border-sky-300/50 bg-sky-300/[0.06]'
                    : 'border-white/10 bg-white/[0.02]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{sample.label}</span>
                  <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-slate-400">
                    {sampleKindLabel(sample.kind)}
                  </span>
                </div>
                <p className="mb-2 text-[12px] leading-6 text-slate-200">{sample.text}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid={`qa-play-server-${sample.id}`}
                    onClick={() => play(sample.id, sample.label, sample.text, 'server')}
                    className="min-h-[40px] rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100"
                  >
                    پخش با صدای سرور
                  </button>
                  <button
                    type="button"
                    data-testid={`qa-play-browser-${sample.id}`}
                    onClick={() => play(sample.id, sample.label, sample.text, 'browser')}
                    disabled={!voice.synthesisSupported}
                    className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    مقایسه با صدای مرورگر
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold text-sky-100">ثبت پخش‌های اخیر</h3>
          <div
            className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]"
            data-testid="qa-history"
          >
            {runs.length === 0 ? (
              <p className="p-3 text-[11px] text-slate-400">هنوز پخشی ثبت نشده است.</p>
            ) : (
              <table className="w-full min-w-[560px] text-right text-[11px]">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="p-2 font-medium">زمان</th>
                    <th className="p-2 font-medium">نمونه</th>
                    <th className="p-2 font-medium">موتور</th>
                    <th className="p-2 font-medium">شروع صدا</th>
                    <th className="p-2 font-medium">پایان صدا</th>
                    <th className="p-2 font-medium">شروع پخش</th>
                    <th className="p-2 font-medium">شروع لب</th>
                    <th className="p-2 font-medium">RMS بیشینه</th>
                    <th className="p-2 font-medium">پایان</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <tr key={run.id} className="border-b border-white/5 last:border-0">
                      <td className="p-2 font-mono text-slate-300">{run.at}</td>
                      <td className="p-2">{run.sample}</td>
                      <td className="p-2">{run.engine === 'browser' ? 'مرورگر' : 'سرور'}</td>
                      <td className="p-2 font-mono">{offsetMs(run.requestedAt, run.audioStartAt)}</td>
                      <td className="p-2 font-mono">{offsetMs(run.requestedAt, run.audioEndAt)}</td>
                      <td className="p-2 font-mono">{latencyMs(run.startLatencyMs)}</td>
                      <td className="p-2 font-mono">{latencyMs(run.lipLatencyMs)}</td>
                      <td className="p-2 font-mono">
                        {run.engine === 'browser' ? '—' : run.peakRms.toFixed(3)}
                      </td>
                      <td className="p-2">{endReasonLabel(run.endReason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            صدای مرورگر از SpeechSynthesis نمونهٔ صوتی (PCM) در اختیار نمی‌گذارد؛ RMS فقط برای صدای
            سرور اندازه‌گیری می‌شود و شکل لب مرورگر از مرزهای متن می‌آید. «تأخیر شروع حرکت لب» از
            لحظهٔ شروع پخش فایل محاسبه می‌شود؛ اگر فایل ابتدا سکوت داشته باشد این عدد بزرگ‌تر دیده
            می‌شود (فایل Edge حدود ۲۰۰ میلی‌ثانیه سکوت ابتدایی دارد و لب با اولین صدای شنیدنی باز
            می‌شود). این پنل موقت است و با حذف <code className="rounded bg-white/10 px-1">?qa=voice</code> از
            نشانی، برای کاربران عادی دیده نمی‌شود.
          </p>
        </div>
      </section>
    </div>
  );
}
