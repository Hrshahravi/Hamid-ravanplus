import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Compass,
  Copy,
  Download,
  FileText,
  Headphones,
  Heart,
  Layers,
  Smile,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STORYBOARD_STEPS } from '../data/platformsData';
import { EXTRA_STRINGS } from '../i18n/extra';
import { localizeStoryboardStep, UI_STRINGS } from '../i18n/translations';
import { LocaleCode, StoryboardStep } from '../types/mindsync';
import { REVIEW_REPORT_FILENAME, REVIEW_REPORT_URL, STATUS_REPORT_FILENAME, STATUS_REPORT_URL } from '../utils/reviewReport';

interface StoryboardDrawerProps {
  lang: LocaleCode;
  open: boolean;
  onClose: () => void;
  onJumpToStep: (step: StoryboardStep) => void;
}

const STAGE_ICONS: Record<number, typeof Smile> = {
  1: Smile,
  2: Compass,
  3: Headphones,
  4: CalendarClock,
  5: Heart,
};

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function StoryboardDrawer({
  lang,
  open,
  onClose,
  onJumpToStep,
}: StoryboardDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Declared before the early return so the hook order never changes on open.
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [statusCopyState, setStatusCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  // Escape to close, Tab trapped inside, page scroll locked, focus restored on close.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const t = UI_STRINGS[lang].storyboard;
  const ex = EXTRA_STRINGS[lang];
  const JumpArrow = lang === 'fa' ? ArrowLeft : ArrowRight;

  // One tap copies the whole report, without opening or downloading it first.
  const copyFrom = async (
    url: string,
    setState: (state: 'idle' | 'copied' | 'failed') => void,
  ) => {    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Report request failed with ${response.status}.`);
      const text = await response.text();
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
  };

  // One tap copies the whole report, without opening or downloading it first.
  const handleCopyReport = () => copyFrom(REVIEW_REPORT_URL, setCopyState);
  const handleCopyStatus = () => copyFrom(STATUS_REPORT_URL, setStatusCopyState);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="storyboard-modal-title"
      data-testid="storyboard-dialog"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#04070e]/75 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div
        ref={panelRef}
        className="spatial-glass max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl p-5 sm:max-h-[88vh] sm:rounded-3xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="liquid-pill flex h-10 w-10 items-center justify-center rounded-xl text-sky-300">
              <Layers aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 id="storyboard-modal-title" className="font-display text-lg font-semibold text-slate-50">
                {t.title}
              </h2>
              <p className="text-xs text-slate-400">{t.subtitle}</p>
            </div>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="liquid-pill inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/15"
          >
            <X aria-hidden="true" className="h-4 w-4" />
            <span>{t.close}</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STORYBOARD_STEPS.map((rawStep) => {
            const step = localizeStoryboardStep(rawStep, lang);
            const Icon = STAGE_ICONS[step.stageNumber] ?? Layers;
            return (
              <article
                key={step.stageNumber}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="liquid-pill flex h-8 w-8 items-center justify-center rounded-lg text-sky-300">
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                      0{step.stageNumber}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-50">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {step.userGoal}
                  </p>
                  <p className="text-[11px] font-medium text-sky-200">
                    {step.emotionalShift}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onJumpToStep(rawStep);
                    onClose();
                  }}
                  className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
                >
                  <span>{t.jump}</span>
                  <JumpArrow aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </article>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-50">
              <FileText aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <span>{ex.report.heading}</span>
            </p>
            <p className="text-xs leading-relaxed text-slate-300">{ex.report.body}</p>
            <p className="text-[11px] leading-relaxed text-slate-400">{ex.report.note}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyReport}
              data-testid="report-copy-button"
              className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15"
            >
              {copyState === 'copied' ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              )}
              <span>
                {copyState === 'copied'
                  ? ex.report.copied
                  : copyState === 'failed'
                    ? ex.report.copyFailed
                    : ex.report.copy}
              </span>
            </button>
            <a
              href={REVIEW_REPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="report-open-link"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{ex.report.open}</span>
            </a>
            <a
              href={REVIEW_REPORT_URL}
              download={REVIEW_REPORT_FILENAME}
              data-testid="report-download-link"
              className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{ex.report.download}</span>
            </a>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-50">
              <FileText aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <span>{ex.report.statusHeading}</span>
            </p>
            <p className="text-xs leading-relaxed text-slate-300">{ex.report.statusBody}</p>
            <p className="text-[11px] leading-relaxed text-slate-400">{ex.report.statusNote}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyStatus}
              data-testid="report-copy-status"
              className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15"
            >
              {statusCopyState === 'copied' ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              )}
              <span>
                {statusCopyState === 'copied'
                  ? ex.report.copied
                  : statusCopyState === 'failed'
                    ? ex.report.copyFailed
                    : ex.report.copy}
              </span>
            </button>
            <a
              href={STATUS_REPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="report-open-status"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{ex.report.open}</span>
            </a>
            <a
              href={STATUS_REPORT_URL}
              download={STATUS_REPORT_FILENAME}
              data-testid="report-download-status"
              className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{ex.report.download}</span>
            </a>
          </div>
        </div>

        <div aria-live="polite" className="min-h-[1rem] text-xs">
          {(copyState === 'copied' || statusCopyState === 'copied') && (
            <p className="text-emerald-300">{ex.report.copiedHint}</p>
          )}
          {(copyState === 'failed' || statusCopyState === 'failed') && (
            <p role="alert" className="text-amber-300">
              {ex.report.copyFailedHint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
