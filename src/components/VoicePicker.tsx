import { Check, Play } from 'lucide-react';
import type { LocaleCode } from '../types/mindsync';
import type { SpeechVoiceApi } from '../voice/useSpeechVoice';

/*
 * The voice picker, shown inside the existing voice-and-text panels.
 *
 * It lists the voices the browser offers for the reading language when there is
 * more than one, lets the visitor preview each with one short sentence, and
 * remembers the chosen voice in this browser only. Nothing is uploaded.
 */
export function VoicePicker({ lang, voice }: { lang: LocaleCode; voice: SpeechVoiceApi }) {
  const fa = lang === 'fa';
  if (voice.usingServerVoice) {
    return (
      <div className="space-y-1 border-t border-white/10 pt-2.5" data-testid="voice-picker-server">
        <p className="text-[11px] font-medium text-emerald-200">
          {fa ? 'صدای فارسی سرور کلینیک فعال است' : 'The clinic server Persian voice is active'}
        </p>
        <p className="text-[11px] leading-relaxed text-slate-400">
          {fa
            ? 'پاسخ‌ها با صدای فارسیِ سرور خوانده می‌شوند و به صدای نصب‌شده روی این دستگاه وابسته نیستند.'
            : 'Answers are read with the server Persian voice, independent of voices installed on this device.'}
        </p>
      </div>
    );
  }
  if (!voice.synthesisSupported || voice.voices.length <= 1) return null;
  return (
    <div className="space-y-2 border-t border-white/10 pt-2.5" data-testid="voice-picker">
      <p className="text-[11px] font-medium text-slate-300">
        {fa ? 'صدای خواندن پاسخ' : 'Voice that reads answers'}
      </p>
      <div
        role="radiogroup"
        aria-label={fa ? 'انتخاب صدای خواندن' : 'Choose the reading voice'}
        className="space-y-1.5"
      >
        {voice.voices.map((option) => {
          const active = voice.chosenVoiceName === option.name;
          return (
            <div
              key={option.name}
              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 ${
                active
                  ? 'border-emerald-300/50 bg-emerald-300/10'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => voice.chooseVoice(option.name)}
                data-testid={`voice-option-${option.name}`}
                className="flex min-h-[36px] min-w-0 flex-1 items-center gap-1.5 text-start text-xs text-slate-100"
              >
                {active ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                  />
                )}
                <span className="truncate" dir="ltr">
                  {option.name}
                </span>
              </button>
              <button
                type="button"
                onClick={() => voice.previewVoice(option.name)}
                aria-label={
                  fa ? `پیش‌نمایش صدای ${option.name}` : `Preview the voice ${option.name}`
                }
                data-testid={`voice-preview-${option.name}`}
                className="liquid-pill inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] text-sky-100 hover:bg-white/15"
              >
                <Play aria-hidden="true" className="h-3 w-3" />
                <span>{fa ? 'پیش‌نمایش' : 'Preview'}</span>
              </button>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] leading-relaxed text-slate-400">
        {fa
          ? 'انتخاب صدا فقط در همین مرورگر ذخیره می‌شود و جایی فرستاده نمی‌شود.'
          : 'The choice is kept in this browser only and is never sent anywhere.'}
      </p>
    </div>
  );
}
