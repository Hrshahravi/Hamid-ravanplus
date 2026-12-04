import {
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  LifeBuoy,
  Phone,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useState } from 'react';
import { EXTRA_STRINGS } from '../i18n/extra';
import { ClinicalPathway, LocaleCode } from '../types/mindsync';

export function UrgentHelpBanner({ lang }: { lang: LocaleCode }) {
  const t = EXTRA_STRINGS[lang].support;
  return (
    <section
      id="urgent-help"
      tabIndex={-1}
      aria-labelledby="urgent-help-title"
      data-testid="urgent-help"
      className="rounded-3xl border border-rose-300/40 bg-rose-400/[0.10] p-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300/40 bg-rose-300/20 text-rose-100">
          <Phone aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="space-y-2">
          <h2 id="urgent-help-title" className="font-display text-base font-semibold text-rose-50">
            {t.urgentTitle}
          </h2>
          <p className="text-sm text-rose-50/90">{t.urgentBody}</p>
          <ol className="list-decimal space-y-1 ps-5 text-xs leading-relaxed text-rose-50/90">
            {t.urgentSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <a
            href="https://findahelpline.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-white"
          >
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t.urgentFind}</span>
          </a>
        </div>
      </div>
    </section>
  );
}

/** Side-by-side explanation of wellness guidance versus clinical care. */
export function SupportDistinction({ lang }: { lang: LocaleCode }) {
  const t = EXTRA_STRINGS[lang].support;
  return (
    <section
      aria-labelledby="support-distinction-title"
      className="spatial-glass space-y-4 rounded-3xl p-6"
    >
      <div>
        <h2 id="support-distinction-title" className="font-display text-base font-semibold text-slate-50">
          {t.heading}
        </h2>
        <p className="text-xs text-slate-400">{t.intro}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-sky-300/30 bg-sky-300/[0.07] p-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {t.wellnessBadge}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{t.wellnessNote}</p>
        </div>
        <div className="rounded-2xl border border-emerald-300/30 bg-emerald-300/[0.07] p-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
            <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
            {t.clinicalBadge}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{t.clinicalNote}</p>
        </div>
      </div>
    </section>
  );
}

const LEVEL_STYLES = [
  'border-rose-300/40 bg-rose-300/[0.08] text-rose-100',
  'border-amber-300/40 bg-amber-300/[0.08] text-amber-100',
  'border-emerald-300/40 bg-emerald-300/[0.08] text-emerald-100',
];

export function CareLevels({ lang }: { lang: LocaleCode }) {
  const t = EXTRA_STRINGS[lang].support;
  return (
    <section
      aria-labelledby="care-levels-title"
      className="spatial-glass space-y-4 rounded-3xl p-6"
    >
      <h2 id="care-levels-title" className="font-display text-base font-semibold text-slate-50">
        {t.levelsHeading}
      </h2>
      <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {t.levels.map((level, idx) => (
          <li key={level.title} className={`rounded-2xl border p-4 ${LEVEL_STYLES[idx]}`}>
            <p className="text-xs font-semibold">{level.title}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{level.body}</p>
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-slate-400">{t.disclaimer}</p>
    </section>
  );
}

/** Clinical block shown inside a pathway: clinician note, who to see, appointment prep. */
export function ClinicalSupportCard({
  lang,
  pathway,
}: {
  lang: LocaleCode;
  pathway: ClinicalPathway;
}) {
  const t = EXTRA_STRINGS[lang].support;
  const [showPrep, setShowPrep] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'fail'>('idle');

  const handleCopy = async () => {
    const text = [t.prepTitle(pathway.title), '', ...t.prepQuestions.map((q) => `- ${q}\n  `)].join(
      '\n',
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('ok');
    } catch {
      setCopyState('fail');
    }
  };

  return (
    <div
      className="space-y-3 rounded-2xl border border-emerald-300/30 bg-emerald-300/[0.06] p-4"
      data-testid="clinical-support-card"
    >
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
        <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
        {t.clinicalBadge}
      </p>
      <p className="text-xs leading-relaxed text-slate-200">{pathway.clinicianNote}</p>
      <p className="text-xs leading-relaxed text-slate-300">
        <span className="font-semibold text-emerald-100">{t.whoLabel}: </span>
        {t.professional[pathway.group]}
      </p>

      <button
        type="button"
        aria-expanded={showPrep}
        onClick={() => setShowPrep((prev) => !prev)}
        className="liquid-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/15"
      >
        <LifeBuoy aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
        <span>{t.prepToggle}</span>
      </button>

      {showPrep && (
        <div className="space-y-2 border-t border-white/10 pt-3">
          <ul className="list-disc space-y-1 ps-5 text-xs text-slate-200">
            {t.prepQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-200 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-100"
          >
            {copyState === 'ok' ? (
              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <ClipboardCopy aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>{t.prepCopy}</span>
          </button>
          <p role="status" className="text-[11px] text-slate-400">
            {copyState === 'ok' ? t.prepCopied : copyState === 'fail' ? t.prepCopyFailed : ''}
          </p>
        </div>
      )}
    </div>
  );
}
